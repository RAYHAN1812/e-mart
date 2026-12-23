import { MAX_IMAGE_BYTES, tooBig } from "@/lib/uploads";

/** Longest side kept for an uploaded photo. The shop never shows a larger one. */
const MAX_SIDE = 2400;
/** Pictures up to this size are sent as they are, unless they carry camera data. */
const KEEP_BYTES = 600 * 1024;

type Sent = { path?: string; error?: string };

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
    // Camera photos stay JPEG. Other pictures may be see-through, which WebP keeps.
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    for (const quality of [0.88, 0.75]) {
      const blob = await encode(canvas, type, quality);
      if (blob && blob.size <= MAX_IMAGE_BYTES) return new File([blob], file.name, { type: blob.type });
    }
  } catch {
    // Not a picture this browser can open.
  }
  return file;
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
