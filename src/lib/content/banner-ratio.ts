import "server-only";
import { cacheLife } from "next/cache";
import { publicEnv } from "@/lib/env";
import { imageSize } from "@/lib/image-size";

/**
 * A banner's width divided by its height, read from the start of the stored file, so phones can reserve the right
 * space before the picture arrives. Null when it can't be read: the browser then learns it once the picture loads.
 */
export async function bannerRatio(url: string): Promise<number | null> {
  "use cache";
  let ratio: number | null = null;
  // Only the shop's own storage is ever asked.
  const storage = `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`;
  if (url.startsWith(storage))
    try {
      const res = await fetch(url, { headers: { Range: "bytes=0-262143" }, signal: AbortSignal.timeout(4000) });
      const found = res.ok ? imageSize(new Uint8Array(await res.arrayBuffer())) : null;
      if (found) ratio = Math.round((found.width / found.height) * 10_000) / 10_000;
    } catch {
      // Storage didn't answer; asked again at the next refresh.
    }
  // A stored file never changes (a new upload gets a new name). A miss is only kept for a short while.
  if (ratio) cacheLife("max");
  else cacheLife("catalog");
  return ratio;
}
