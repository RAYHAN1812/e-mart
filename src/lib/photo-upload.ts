import type { MediaArea } from "@/lib/media-areas";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, tooBig, wrongKind } from "@/lib/uploads";

/** Longest side kept for an uploaded photo. The shop never shows a larger one. */
const MAX_SIDE = 2400;
/** Pictures up to this size are sent as they are, unless they carry camera data. */
const KEEP_BYTES = 600 * 1024;

type Sent = { path?: string; error?: string };

/** What a file input for pictures accepts. */
export const PICTURE_FILES = IMAGE_TYPES.join(",");

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

/**
 * Prepares a picture in the browser before it is sent. Phone photos are made smaller, so they fit the upload limit and
 * open quickly, and lose their hidden camera data, such as where they were taken. Moving pictures and files this
 * browser can't read are left alone; the server decides about those.
 */
export async function preparePhoto(file: File): Promise<File> {
  try {
    const head = new TextDecoder("latin1").decode(await file.slice(0, 64 * 1024).arrayBuffer());
    if (/ANIM|avis/.test(head)) return file;
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
    if (scale === 1 && file.size <= KEEP_BYTES && !/Exif\0|EXIF|eXIf/.test(head)) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const pen = canvas.getContext("2d");
    if (!pen) return file;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    return (await canvasToPhoto(canvas, file)) ?? file;
  } catch {
    // Not a picture this browser can open.
  }
  return file;
}

/** A drawing as a file that fits the upload limit. `from` is the picture it was made of; null when no try is small enough. */
export async function canvasToPhoto(canvas: HTMLCanvasElement, from: File): Promise<File | null> {
  // Camera photos stay JPEG. Other pictures may be see-through, which WebP keeps.
  const type = from.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  for (const quality of [0.88, 0.75]) {
    const blob = await encode(canvas, type, quality);
    // A browser that can't write WebP answers with a PNG, so the name's ending follows what really came out.
    if (blob && blob.size <= MAX_IMAGE_BYTES)
      return new File([blob], `${from.name.replace(/\.[^.]*$/, "")}.${blob.type.split("/")[1]}`, { type: blob.type });
  }
  return null;
}

export type Uploaded = { path: string; width: number; height: number };
/** How far one upload is: getting ready, on its way in percent, or being checked and stored. */
export type UploadStep = "preparing" | number | "checking";

const NO_ANSWER = "The picture couldn't be sent. Check your connection and try again.";

/**
 * Stores one picture, a file or the address of one on another site, and reports how far it is. Always answers: with the
 * stored picture, or with the reason in plain words.
 */
export async function uploadPicture(
  from: File | string,
  area: MediaArea,
  onStep: (step: UploadStep) => void = () => {},
  signal?: AbortSignal,
): Promise<Uploaded | { error: string }> {
  onStep("preparing");
  const form = new FormData();
  form.set("area", area);
  if (typeof from === "string") form.set("link", from);
  else {
    if (from.type && !IMAGE_TYPES.includes(from.type)) return { error: wrongKind };
    const photo = await preparePhoto(from);
    if (photo.size > MAX_IMAGE_BYTES) return { error: tooBig };
    form.set("file", photo);
  }
  if (signal?.aborted) return { error: "Stopped." };
  return new Promise((done) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/admin/media");
    request.responseType = "json";
    request.timeout = 180_000;
    request.upload.onprogress = (e) => e.lengthComputable && onStep(Math.round((e.loaded / e.total) * 100));
    request.upload.onload = () => onStep("checking");
    request.onload = () => {
      const answer = request.response as (Partial<Uploaded> & { error?: string }) | null;
      if (request.status === 200 && answer?.path) return done(answer as Uploaded);
      if (request.responseURL.includes("/admin/login"))
        return done({ error: "You're signed out. Sign in again in another tab, then try again." });
      done({ error: answer?.error ?? (request.status === 413 ? tooBig : NO_ANSWER) });
    };
    request.onerror = request.ontimeout = () => done({ error: NO_ANSWER });
    request.onabort = () => done({ error: "Stopped." });
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(form);
  });
}

/** Sends one picture to an upload action. Always answers, so a form can't stay on "Uploading…". */
export async function sendPhoto(file: File, upload: (form: FormData) => Promise<Sent>): Promise<Sent> {
  try {
    const photo = await preparePhoto(file);
    if (photo.size > MAX_IMAGE_BYTES) return { error: tooBig };
    const form = new FormData();
    form.set("file", photo);
    const sent = await upload(form);
    return sent.path ? { path: sent.path } : { error: sent.error ?? "Upload failed. Try again." };
  } catch {
    return { error: "The picture couldn't be sent. Check your connection and try again." };
  }
}
