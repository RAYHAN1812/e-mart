import { imageSize } from "./image-size";

/** The hosting accepts requests up to 4.5 MB (see serverActions.bodySizeLimit in next.config.ts). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const tooBig = "Images must be 4 MB or smaller.";
export const wrongKind = "Use a JPG, PNG, WebP or AVIF image.";
const damaged = "This picture is damaged or not complete. Save it again or choose another one.";

/** What a file picker offers. Without HEIC in the list an iPhone turns its photos into JPG by itself. */
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
/** Many more dots than any screen has. A small file can claim a huge picture to make a browser run out of memory. */
const MAX_PIXELS = 60_000_000;

/**
 * Checks an uploaded image by its first bytes, not the browser-supplied type, so a renamed
 * HTML or script file can't be stored as a "photo". Returns the real type and extension.
 */
export function sniffImage(head: Uint8Array): { type: string; ext: string } | null {
  const b = (i: number) => head[i];
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (b(0) === 0x89 && ascii(1, 4) === "PNG" && b(4) === 0x0d && b(5) === 0x0a)
    return { type: "image/png", ext: "png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { type: "image/webp", ext: "webp" };
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return { type: "image/avif", ext: "avif" };
  return null;
}

/** False for a picture whose end is missing, for example after a broken copy. AVIF has no simple end mark. */
function isComplete(bytes: Uint8Array, ext: string): boolean {
  const ends = (mark: number[]) => {
    for (let i = bytes.length - mark.length; i > 0; i--) if (mark.every((m, k) => bytes[i + k] === m)) return true;
    return false;
  };
  if (ext === "jpg") return ends([0xff, 0xd9]);
  if (ext === "png") return ends([0x49, 0x45, 0x4e, 0x44]);
  if (ext === "webp") return new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true) + 8 <= bytes.length;
  return true;
}

export type CheckedImage = { file: File; type: string; ext: string; width: number; height: number };

/**
 * Validates an uploaded picture: size, the name's extension, the type the browser claims, and then the content itself,
 * which decides the type and extension it is stored with.
 */
export async function checkImage(file: unknown): Promise<CheckedImage | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image." };
  if (file.size > MAX_IMAGE_BYTES) return { error: tooBig };
  const ending = file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1];
  if (ending && !/^(jpe?g|jfif|png|webp|avif)$/i.test(ending)) return { error: wrongKind };
  if (file.type && ![...IMAGE_TYPES, "application/octet-stream"].includes(file.type)) return { error: wrongKind };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes.subarray(0, 16));
  if (!kind) return { error: wrongKind };
  const size = imageSize(bytes);
  if (!size || !isComplete(bytes, kind.ext)) return { error: damaged };
  if (size.width * size.height > MAX_PIXELS)
    return { error: `This picture is ${size.width} × ${size.height}. Make it smaller first.` };
  return { file, ...kind, ...size };
}
