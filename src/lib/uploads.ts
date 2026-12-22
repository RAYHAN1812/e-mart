/**
 * Checks an uploaded image by its first bytes, not the browser-supplied type, so a renamed
 * HTML or script file can't be stored as a "photo". Returns the real type and extension.
 */
/** The hosting accepts requests up to 4.5 MB (see serverActions.bodySizeLimit in next.config.ts). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const tooBig = "Images must be 4 MB or smaller.";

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

/** Validates an uploaded image file: size, then real format from its bytes. */
export async function checkImage(
  file: FormDataEntryValue | null,
): Promise<{ file: File; type: string; ext: string } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image." };
  if (file.size > MAX_IMAGE_BYTES) return { error: tooBig };
  const kind = sniffImage(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!kind) return { error: "Use a JPG, PNG, WebP or AVIF image." };
  return { file, ...kind };
}
