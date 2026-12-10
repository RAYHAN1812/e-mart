/**
 * A path on this site to send someone back to after signing in, or the fallback.
 * Blocks links to other sites: "//evil.com" and "/\evil.com" both leave the site in browsers.
 */
export function safeLocalPath(next: unknown, fallback: string): string {
  if (typeof next !== "string" || next.length > 500) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
