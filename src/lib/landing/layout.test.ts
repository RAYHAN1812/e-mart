import { describe, expect, it } from "vitest";
import { defaultLandingConfig, normalizeLandingConfig, type LandingBanner } from "./config";
import { bannerCountdown, bannerLive, bannersAt, resolveLayout, sectionOn } from "./layout";
import { landingFontIds, landingTypographyCss } from "./typography";

const banner = (over: Partial<LandingBanner> = {}): LandingBanner => ({
  id: "b1",
  enabled: true,
  image_path: "landing-pages/a.png",
  alt: "",
  link_url: "",
  position: "after_hero",
  device: "all",
  starts_at: "",
  ends_at: "",
  countdown_enabled: false,
  countdown_label: "",
  countdown_starts_at: "",
  countdown_ends_at: "",
  image_w: null,
  image_h: null,
  mobile_image_path: "",
  mobile_w: null,
  mobile_h: null,
  heading: "",
  description: "",
  button_label: "",
  bg_color: null,
  text_color: null,
  ...over,
});
// 2026-12-25 12:00 in Dhaka (UTC+6) is 06:00 UTC.
const at = (iso: string) => new Date(iso).getTime();

describe("layout", () => {
  it("uses the standard order for old pages and keeps the older switches", () => {
    const cfg = defaultLandingConfig();
    cfg.sections.show_faq = false;
    const list = resolveLayout(cfg);
    expect(list.map((s) => s.type)).toEqual([
      "media",
      "trust",
      "features",
      "showcase",
      "description",
      "reviews",
      "order",
      "faq",
    ]);
    expect(
      sectionOn(
        cfg,
        list.find((s) => s.type === "faq")!,
      ),
    ).toBe(false);
  });
  it("repairs a saved layout: no duplicates, the order form is always present and on", () => {
    const cfg = defaultLandingConfig();
    const base = resolveLayout(cfg);
    cfg.layout.sections = [
      base.find((s) => s.type === "faq")!,
      base.find((s) => s.type === "faq")!,
      { ...base.find((s) => s.type === "trust")!, enabled: false },
    ];
    const list = resolveLayout(cfg);
    expect(list.filter((s) => s.type === "faq")).toHaveLength(1);
    expect(list.some((s) => s.type === "order" && s.enabled)).toBe(true);
    expect(
      sectionOn(
        cfg,
        list.find((s) => s.type === "trust")!,
      ),
    ).toBe(false);
  });
  it("drops one bad saved entry without resetting the page", () => {
    const cfg = normalizeLandingConfig({
      theme: { bg_color: "#112233" },
      layout: {
        sections: [
          { id: "x", type: "bogus" },
          { id: "t", type: "text", title: "Hi" },
        ],
      },
      banners: {
        items: [
          { id: "b", image_path: "" },
          { id: "ok", image_path: "a/b.png" },
        ],
      },
      typography: { headline: { color: "not-a-colour" }, footer: { color: "#abcdef" } },
    });
    expect(cfg.theme.bg_color).toBe("#112233");
    expect(cfg.layout.sections.map((s) => s.id)).toEqual(["t"]);
    expect(cfg.banners.items.map((b) => b.id)).toEqual(["ok"]);
    expect(Object.keys(cfg.typography)).toEqual(["footer"]);
  });
});

describe("banner countdown (own settings, Dhaka time)", () => {
  it("is off by default and independent of the page countdown", () => {
    expect(bannerCountdown(banner({ ends_at: "2026-12-26T12:00" }), at("2026-12-25T06:00:00Z"))).toBeNull();
  });
  it("counts down to its own end, else to the banner end", () => {
    const own = banner({ countdown_enabled: true, ends_at: "2026-12-30T12:00", countdown_ends_at: "2026-12-26T12:00" });
    expect(bannerCountdown(own, at("2026-12-25T06:00:00Z"))?.endsAtIso).toBe("2026-12-26T06:00:00.000Z");
    const inherit = banner({ countdown_enabled: true, ends_at: "2026-12-30T12:00" });
    expect(bannerCountdown(inherit, at("2026-12-25T06:00:00Z"))?.endsAtIso).toBe("2026-12-30T06:00:00.000Z");
  });
  it("hides before its start and after its end, and with no end at all", () => {
    const b = banner({
      countdown_enabled: true,
      countdown_starts_at: "2026-12-25T12:00",
      countdown_ends_at: "2026-12-26T12:00",
    });
    expect(bannerCountdown(b, at("2026-12-25T05:59:00Z"))).toBeNull();
    expect(bannerCountdown(b, at("2026-12-25T06:00:00Z"))).not.toBeNull();
    expect(bannerCountdown(b, at("2026-12-26T06:00:00Z"))).toBeNull();
    expect(bannerCountdown(banner({ countdown_enabled: true }), at("2026-12-25T06:00:00Z"))).toBeNull();
  });
  it("old saved banners without countdown fields still load", () => {
    const cfg = normalizeLandingConfig({ banners: { items: [{ id: "old", image_path: "landing-pages/a.png" }] } });
    expect(cfg.banners.items[0]).toMatchObject({ id: "old", countdown_enabled: false, countdown_ends_at: "" });
  });
});

describe("banner schedule (Dhaka time)", () => {
  it("is live only between start and end", () => {
    const b = banner({ starts_at: "2026-12-25T12:00", ends_at: "2026-12-26T12:00" });
    expect(bannerLive(b, at("2026-12-25T05:59:00Z"))).toBe(false);
    expect(bannerLive(b, at("2026-12-25T06:00:00Z"))).toBe(true);
    expect(bannerLive(b, at("2026-12-26T05:59:00Z"))).toBe(true);
    expect(bannerLive(b, at("2026-12-26T06:00:00Z"))).toBe(false);
  });
  it("respects on/off and filters by position", () => {
    const cfg = defaultLandingConfig();
    cfg.banners.items = [banner(), banner({ id: "b2", enabled: false }), banner({ id: "b3", position: "top" })];
    expect(bannersAt(cfg, "after_hero", Date.now()).map((b) => b.id)).toEqual(["b1"]);
    expect(bannersAt(cfg, "top", Date.now()).map((b) => b.id)).toEqual(["b3"]);
  });
});

describe("typography css", () => {
  const st = {
    font: "poppins",
    color: "#112233",
    mobile: { size: 24, weight: 700, align: "center" as const, line_height: 1.4 },
    desktop: { size: 40, weight: null, align: null, line_height: null },
  };
  it("emits separate mobile and desktop rules and skips empty settings", () => {
    const css = landingTypographyCss({ headline: st });
    expect(css).toContain(".lp-root [data-lp=headline]{font-family:var(--f-poppins)");
    expect(css).toContain(
      "@media (max-width: 639.98px){.lp-root [data-lp=headline]{font-size:24px;font-weight:700;text-align:center;line-height:1.4}}",
    );
    expect(css).toContain("@media (min-width: 640px){.lp-root [data-lp=headline]{font-size:40px}}");
    expect(landingFontIds({ headline: st })).toEqual(["poppins"]);
  });
  it("ignores unknown element keys", () => {
    expect(landingTypographyCss({ "x]{}body{display:none": st })).toBe("");
  });
});

describe("typography for the editor preview", () => {
  it("applies one device's sizes outright instead of media queries", () => {
    const t = {
      headline: {
        font: null,
        color: null,
        mobile: { size: 22, weight: null, align: null, line_height: 1.4 },
        desktop: { size: 60, weight: 700, align: null, line_height: null },
      },
    } as never;
    const mobile = landingTypographyCss(t, ".lp-preview", "mobile");
    expect(mobile).toContain(".lp-preview [data-lp=headline]{font-size:22px");
    expect(mobile).toContain("line-height:1.4");
    expect(mobile).not.toContain("@media");
    expect(mobile).not.toContain("60px");
    expect(landingTypographyCss(t, ".lp-preview", "desktop")).toContain("font-size:60px");
  });
});
