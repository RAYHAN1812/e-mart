import { publicEnv } from "@/lib/env";

/** Resolves a stored media path to a URL: absolute paths and URLs pass through, others are Supabase Storage keys. */
export function mediaUrl(path: string | null | undefined, bucket = "product-media"): string | null {
  if (!path) return null;
  if (path.startsWith("/") || path.startsWith("http")) return path;
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL) return null;
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
}
