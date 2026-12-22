import { mediaUrl } from "@/lib/media";

/** Logo, icon and share image addresses: a picture uploaded here or one of the site's own files. Never another website. */
export function siteImage(raw: string): { ok: true; url: string | null } | { ok: false } {
  const v = raw.trim();
  if (!v) return { ok: true, url: null };
  if (/^\/(?!\/)[\w\-./]+\.(png|jpe?g|webp|avif)$/i.test(v) && !v.includes("..")) return { ok: true, url: v };
  const base = mediaUrl("x", "site-media")?.slice(0, -1);
  if (
    base &&
    v.startsWith(base) &&
    /^[\w\-./]+\.(png|jpe?g|webp|avif)$/i.test(v.slice(base.length)) &&
    !v.includes("..")
  )
    return { ok: true, url: v };
  return { ok: false };
}
