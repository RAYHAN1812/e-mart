import { describe, expect, it } from "vitest";
import {
  CHECKOUT_FIELDS,
  CUSTOM_SECTIONS,
  DEFAULT_CHECKOUT,
  DEFAULT_DEVICE_LOOK,
  layoutSectionSchema,
  MAX_COMPARE_COLUMNS,
  normalizeLandingConfig,
} from "./config";
import { blankSection } from "./layout";
import { landingCheckoutCss, landingStyleCss } from "./section-style";

const again = (config: Record<string, unknown>) => normalizeLandingConfig(JSON.parse(JSON.stringify(config)));

describe("new kinds of sections", () => {
  it("keep what staff wrote, for every kind", () => {
    const layout = CUSTOM_SECTIONS.map((t) => ({ ...blankSection(t, "x"), title: `My ${t}`, id: `s-${t}` }));
    const saved = again({ layout: { sections: layout } }).layout.sections.filter((s) => s.id.startsWith("s-"));
    expect(saved.map((s) => [s.type, s.title])).toEqual(CUSTOM_SECTIONS.map((t) => [t, `My ${t}`]));
  });

  it("keep rows in their order, without a small limit", () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ id: `i${i}`, title: `Row ${i}`, value: `${i}`, unit: "cm" }));
    const [s] = again({
      layout: {
        sections: [{ ...blankSection("specs", "x"), id: "s1", items }],
      },
    }).layout.sections.filter((x) => x.type === "specs");
    expect(s!.items.map((i) => i.title)).toEqual(items.map((i) => i.title));
    expect(s!.items[59]).toMatchObject({ value: "59", unit: "cm" });
  });

  it("an unsafe link, too many columns or a made-up size can't be saved", () => {
    const text = { ...blankSection("text", "x"), id: "s1" };
    const columns = Array.from({ length: MAX_COMPARE_COLUMNS + 1 }, (_, i) => ({ id: `c${i}`, label: `C${i}` }));
    const ok = (section: object) => layoutSectionSchema.safeParse(section).success;
    expect(ok(text)).toBe(true);
    expect(ok({ ...text, button_url: "javascript:alert(1)" })).toBe(false);
    expect(ok({ ...text, video_url: "https://evil.example/v" })).toBe(false);
    expect(ok({ ...text, compare: { columns, rows: [] } })).toBe(false);
    expect(ok({ ...text, style: { ...text.style, mobile: { pad_top: "1;}body{x" } } })).toBe(false);
    expect(ok({ ...text, style: { ...text.style, desktop: { bg_color: "red;}" } } })).toBe(false);
  });
});

describe("phone and computer design", () => {
  it("puts each in its own screen size, and nothing where nothing was chosen", () => {
    const s = blankSection("text", "x");
    const config = again({
      layout: {
        sections: [
          {
            ...s,
            id: "sec1",
            style: {
              ...s.style,
              mobile: { ...DEFAULT_DEVICE_LOOK, pad_top: 13 },
              desktop: { ...DEFAULT_DEVICE_LOOK, pad_top: 77, bg_color: "#123456" },
            },
          },
        ],
      },
    });
    const css = landingStyleCss(config.theme, config.layout.sections);
    const [phone, large] = [css.indexOf("13px"), css.indexOf("77px")];
    expect(phone).toBeGreaterThan(-1);
    expect(large).toBeGreaterThan(-1);
    expect(css.slice(0, phone)).toMatch(/max-width:\s*639/);
    expect(css.slice(0, large)).toMatch(/min-width:\s*640/);
    expect(css).toContain("#123456");
  });
});

describe("order form design", () => {
  it("an old page gets the standard form, and it adds no styles", () => {
    const config = again({});
    expect(config.checkout).toEqual(DEFAULT_CHECKOUT);
    expect(config.bar.whatsapp_float).toBe("off");
    expect(landingCheckoutCss(config.checkout)).toBe("");
  });

  it("an emptied text stays empty, the order button always has one, and every field stays in the form", () => {
    const { checkout } = again({
      checkout: { ...DEFAULT_CHECKOUT, heading: "", name_placeholder: "", button_text: "", order: ["phone", "phone"] },
    });
    expect(checkout.heading).toBe("");
    expect(checkout.name_placeholder).toBe("");
    expect(checkout.button_text).toBe(DEFAULT_CHECKOUT.button_text);
    expect(checkout.order[0]).toBe("phone");
    expect([...checkout.order].sort()).toEqual([...CHECKOUT_FIELDS].sort());
  });

  it("writes colours and sizes", () => {
    const css = landingCheckoutCss({
      ...DEFAULT_CHECKOUT,
      input_bg: "#ABCDEF",
      mobile: { ...DEFAULT_CHECKOUT.mobile, input_size: 19 },
    });
    expect(css).toContain("#ABCDEF");
    expect(css).toContain("19px");
  });
});
