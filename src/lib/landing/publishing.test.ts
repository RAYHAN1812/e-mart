import { describe, expect, it } from "vitest";
import { defaultLandingConfig, normalizeLandingConfig } from "./config";
import { rowToForm } from "./form-value";
import { blankSection, campaignOpen, nextChange, sectionLive } from "./layout";
import { headlineVariant, landingVariants } from "./prices";
import { contrastRatio, landingStyleCss, landingVars } from "./section-style";

// 2026-12-25 12:00 in Dhaka (UTC+6) is 06:00 UTC.
const noon = Date.parse("2026-12-25T06:00:00Z");
const variant = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Default",
  price: 100_000,
  compare_at_price: null,
  available: 5,
  options: null,
};
const priced = (price: number, campaign = {}) => {
  const cfg = defaultLandingConfig();
  cfg.offers = {
    ...cfg.offers,
    items: [{ variant_id: variant.id, price, original_price: 150_000, enabled: true }],
  } as typeof cfg.offers;
  cfg.campaign = { ...cfg.campaign, ...campaign };
  return cfg;
};
const stored = (config: unknown) =>
  normalizeLandingConfig(config, { benefits: [], offer_ends_at: null, show_reviews: true });

describe("campaign dates", () => {
  it("run from the start minute until the end minute, in Dhaka time", () => {
    const cfg = priced(80_000, { starts_at: "2026-12-25T12:00", ends_at: "2026-12-25T13:00" });
    expect(campaignOpen(cfg, noon - 1)).toBe(false);
    expect(campaignOpen(cfg, noon)).toBe(true);
    expect(campaignOpen(cfg, noon + 3600_000)).toBe(false);
  });
  it("treats an unreadable date as ended, never as always on", () => {
    expect(campaignOpen(stored({ campaign: { ends_at: "2026-02-31T10:00" } }), noon)).toBe(false);
  });
  it("tells an open page when something next starts or ends", () => {
    const cfg = priced(80_000, { starts_at: "2026-12-25T12:30", ends_at: "2026-12-26T00:00" });
    expect(nextChange(cfg, noon)).toBe(noon + 30 * 60_000);
    expect(nextChange(defaultLandingConfig(), noon)).toBeNull();
  });
});

describe("landing prices", () => {
  it("apply only while the campaign runs", () => {
    expect(landingVariants([variant], priced(80_000), noon, "Name")[0]).toMatchObject({
      price: 100_000,
      sale_price: 80_000,
    });
    const ended = priced(80_000, { ends_at: "2026-12-25T12:00" });
    expect(landingVariants([variant], ended, noon, "Name")[0]!.sale_price).toBeUndefined();
  });
  it("are not shown when checkout would refuse them for being below cost", () => {
    const costs = new Map([[variant.id, 90_000]]);
    expect(landingVariants([variant], priced(80_000), noon, "Name", new Map(), costs)[0]!.sale_price).toBeUndefined();
  });
  it("say delivery is free only where checkout makes it free", () => {
    const from = (options: Record<string, string>, freeFrom?: number | null) =>
      landingVariants([{ ...variant, options }], priced(1e9), noon, "N", undefined, undefined, freeFrom)[0]!.free_from;
    expect([from({}), from({}, null), from({}, 3), from({ _free_delivery: "1" }, 3)]).toEqual([null, null, 3, 1]);
  });
  it("show the first option in stock in the headline", () => {
    const [a, b] = landingVariants(
      [
        { ...variant, available: 0 },
        { ...variant, id: "b" },
      ],
      priced(1e9),
      noon,
      "N",
    );
    expect(headlineVariant([a!, b!])?.id).toBe("b");
  });
});

describe("section design", () => {
  it("shows a scheduled section only inside its dates", () => {
    const cfg = defaultLandingConfig();
    const s = { ...blankSection("text", "text-1"), title: "Eid", starts_at: "2026-12-25T12:01" };
    expect(sectionLive(cfg, s, noon)).toBe(false);
    expect(sectionLive(cfg, s, noon + 60_000)).toBe(true);
  });
  it("drops colours and sizes that are not real, so nothing can break out of the style sheet", () => {
    const cfg = stored({
      theme: { border_color: "red;}body{display:none" },
      layout: { sections: [{ ...blankSection("text", "text-1"), style: { bg_color: "url(x)" } }] },
    });
    expect(cfg.theme.border_color).toBeNull();
    expect(landingStyleCss(cfg.theme, cfg.layout.sections)).not.toContain("display:none");
    expect(landingVars({ ...cfg.theme, price_color: "#C81E1E" })["--lp-price"]).toBe("#C81E1E");
    expect(cfg.layout.sections.every((x) => x.style.bg_color === null)).toBe(true);
  });
  it("measures contrast", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
  });
});

it("an old row opens in the editor with its plain text and Dhaka times", () => {
  const f = rowToForm({
    id: "x",
    product_id: "p",
    slug: "a",
    title: "T",
    headline: "Old headline",
    subheadline: null,
    hero_image_path: null,
    video_url: null,
    benefits: [],
    faqs: null,
    offer_text: null,
    offer_ends_at: "2026-12-25T06:00:00Z",
    cta_label: "Order",
    show_reviews: true,
    config: {},
  });
  expect(f.config.hero.title_html).toBe("Old headline");
  expect(f.offer_ends_at).toBe("2026-12-25T12:00");
  expect(f.faqs).toEqual([]);
});
