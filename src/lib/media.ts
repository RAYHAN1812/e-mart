/** Resolves a stored media path to a URL: absolute paths and URLs pass through, others are Supabase Storage keys. */
export function mediaUrl(path: string | null | undefined, bucket = "product-media"): string | null {
  if (!path) return null;
  if (path.startsWith("/") || path.startsWith("http")) return path;
  // Read directly (not through lib/env, which would ship the zod validation library to every shopper's browser).
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base}/storage/v1/object/public/${bucket}/${path}`;
}

/** The other way round: the stored path behind an address in the shop's own storage. Anything else stays as it is. */
export function storagePath(url: string, bucket = "product-media"): string {
  const folder = mediaUrl("-", bucket)?.slice(0, -1);
  return folder && url.startsWith(folder) ? url.slice(folder.length) : url;
}
