import { describe, expect, it } from "vitest";
import { defaultLandingConfig, normalizeLandingConfig, type LandingBanner } from "./config";
import {
  bannerCountdown,
  bannerLive,
  bannersAt,
  blankSection,
  fillStandardTexts,
  resolveLayout,
  sectionOn,
} from "./layout";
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
    const cfg = defaultLandingConfig();
    expect(landingFontIds({ ...cfg, typography: { headline: st } })).toEqual(["poppins"]);
    const own = { ...blankSection("text", "text-1"), text_styles: { title: st } };
    expect(landingFontIds({ ...cfg, layout: { sections: [own] } })).toEqual(["poppins"]);
  });
  it("gives every section its own sizes, and drops ids and parts it does not know", () => {
    const css = landingTypographyCss(undefined, [
      { id: "features", text_styles: { title: st } },
      { id: 'bad"]{}', text_styles: { title: st } },
      { id: "faq", text_styles: { "bad]{}": st } },
    ]);
    expect(css).toContain('.lp-root [data-sec="features"] [data-part=title]{font-size:24px');
    expect(css).toContain("@media (min-width: 640px)");
    expect(css).not.toContain("bad");
  });
  it("ignores unknown element keys", () => {
    expect(landingTypographyCss({ "x]{}body{display:none": st })).toBe("");
  });
});

describe("standard texts", () => {
  it("writes the old wording into a page once, and then leaves removed texts removed", () => {
    const old = normalizeLandingConfig({ features: { title_html: "", items: [] }, trust: { items: [] } });
    const first = fillStandardTexts(old, "Buy");
    const section = (c: typeof first, type: string) => c.layout.sections.find((s) => s.type === type)!;
    expect(first.blank_hides).toBe(true);
    expect(first.features.title_html).not.toBe("");
    expect(first.trust.items.length).toBeGreaterThan(0);
    expect(section(first, "order").title).not.toBe("");
    expect(section(first, "features")).toMatchObject({ button_label: "Buy", button_url: "#order" });

    const emptied = {
      ...first,
      features: { ...first.features, title_html: "" },
      trust: { ...first.trust, items: [] },
      hero: { ...first.hero, subtitle_html: "", whatsapp_label: "" },
      layout: {
        sections: first.layout.sections.map((s) => ({ ...s, title: "", subtitle: "", button_label: "" })),
      },
    };
    const again = fillStandardTexts(normalizeLandingConfig(JSON.parse(JSON.stringify(emptied))), "Buy");
    expect(again).toEqual(emptied);
  });
  it("does not bring out a button that had no link", () => {
    const cfg = defaultLandingConfig();
    cfg.layout.sections = [{ ...blankSection("text", "text-1"), button_label: "Old" }];
    expect(fillStandardTexts(cfg, "Buy").layout.sections[0]!.button_label).toBe("");
  });
});
