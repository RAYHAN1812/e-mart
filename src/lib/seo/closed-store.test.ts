import { afterEach, describe, expect, it, vi } from "vitest";

/** What the shop at this address sends to search engines, with SITE_INDEXABLE set to this value. */
async function shop(flag: string | undefined) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.com");
  vi.stubEnv("SITE_INDEXABLE", flag);
  const { default: config } = await import("../../../next.config");
  const { default: robots } = await import("@/app/robots");
  const rules = (await config.headers!()).filter((r) => r.headers.some((h) => h.key === "X-Robots-Tag"));
  return { noindex: rules.map((r) => r.source), robots: robots() };
}

afterEach(() => vi.unstubAllEnvs());

describe("a store closed to search engines", () => {
  it("sends noindex on every page and lets crawlers in to read it, only while SITE_INDEXABLE is false", async () => {
    const closed = await shop("false");
    expect(closed.noindex).toEqual(["/:path*", "/admin/:path*"]);
    expect(closed.robots).toEqual({ rules: { userAgent: "*", allow: "/" } });

    // Not set (Sadid Mart), empty or "true": an open shop, where only the staff pages stay out.
    for (const flag of [undefined, "", "true"]) {
      const open = await shop(flag);
      expect(open.noindex).toEqual(["/admin/:path*"]);
      expect(open.robots.sitemap).toBe("https://shop.example.com/sitemap.xml");
      expect(open.robots.rules).toMatchObject({
        allow: "/",
        disallow: expect.arrayContaining(["/admin", "/checkout"]),
      });
    }
  });
});
