import "server-only";
import { gtmIdSchema } from "./config";

export type ContainerCheck = "published" | "missing" | "no-answer";

/**
 * Asks Google for the container's public script, the same file a visitor's browser loads. Google answers 404 when the
 * container doesn't exist or nothing has been published in it yet. Only the container id is sent.
 */
export async function checkContainer(id: string): Promise<ContainerCheck> {
  if (!gtmIdSchema.safeParse(id).success) return "missing";
  try {
    const res = await fetch(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    await res.body?.cancel();
    return res.ok ? "published" : res.status === 404 ? "missing" : "no-answer";
  } catch {
    return "no-answer";
  }
}
