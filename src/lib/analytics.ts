export type EventKind = "home" | "category" | "product" | "search" | "cart" | "checkout" | "order_complete" | "other";
export type Device = "mobile" | "tablet" | "desktop";

/** What a page is, and the path to store. Order numbers, tokens and query strings are never kept. */
export function classifyPath(raw: string): { kind: EventKind; path: string } | null {
  const path = raw.split(/[?#]/)[0] || "/";
  if (!path.startsWith("/") || path.length > 200) return null;
  if (path.startsWith("/admin") || path.startsWith("/api")) return null;
  if (path === "/") return { kind: "home", path };
  if (path.startsWith("/product/")) return { kind: "product", path };
  if (path.startsWith("/c/")) return { kind: "category", path };
  if (path.startsWith("/search")) return { kind: "search", path: "/search" };
  if (path === "/cart") return { kind: "cart", path };
  if (path === "/checkout") return { kind: "checkout", path };
  if (path.startsWith("/order-success/")) return { kind: "order_complete", path: "/order-success/*" };
  if (path.startsWith("/order/")) return { kind: "order_complete", path: "/order/*" };
  return { kind: "other", path };
}

export function deviceOf(userAgent: string): Device {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(userAgent)) return "tablet";
  if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(userAgent)) return "mobile";
  return "desktop";
}

export const isBot = (userAgent: string) =>
  !userAgent ||
  /bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse|headless|monitor|curl|wget/i.test(userAgent);

/** A short traffic-source label from the UTM source or the referring site. */
export function sourceOf(utm: string, referrer: string, siteHost: string): string {
  const u = utm
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 40);
  if (u) return u;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host === siteHost.replace(/^www\./, "")) return "direct";
    return host.slice(0, 60);
  } catch {
    return "direct";
  }
}
