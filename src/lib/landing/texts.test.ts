import { describe, expect, it } from "vitest";
import { TEXT_GROUPS } from "@/app/admin/(console)/landing-pages/[id]/text-fields";
import { quoteErrorText } from "@/lib/checkout/messages";
import { normalizeLandingConfig } from "./config";
import { cleanTexts, LANDING_TEXTS, ownMessage, textOf, withText } from "./texts";
import { landingTypographyCss, TYPO_ELEMENTS } from "./typography";

const none = { size: null, weight: null, align: null, line_height: null };
const style = (color: string, align: "center" | null = null) => ({
  font: null,
  color,
  mobile: { ...none, size: 11, align },
  desktop: { ...none, size: 22, align },
});

describe("the small texts of a landing page", () => {
  it("all have a place in the editor, once", () => {
    expect(TEXT_GROUPS.flatMap((g) => g.fields.map((f) => f.key)).sort()).toEqual(Object.keys(LANDING_TEXTS).sort());
    // One name for two things would style both.
    expect(TYPO_ELEMENTS.filter((e) => e.key in LANDING_TEXTS)).toEqual([]);
  });

  it("have the standard wording until a page has its own, and nothing when left empty", () => {
    expect(textOf(undefined, "sum_subtotal")).toBe("পণ্যের মূল্য");
    expect(textOf({ sum_subtotal: "Price" }, "sum_subtotal")).toBe("Price");
    expect(textOf({ sum_subtotal: " " }, "sum_subtotal")).toBe("");
  });

  it("never lose what a shopper needs to finish an order", () => {
    for (const key of ["sum_total", "sum_delivery", "err_phone", "area_inside", "out_of_stock"] as const)
      expect(textOf({ [key]: "" }, key)).toBe(LANDING_TEXTS[key]);
  });

  it("fill in names and amounts, and drop empty brackets", () => {
    expect(textOf({}, "sum_delivery", { area: "ঢাকা" })).toBe("ডেলিভারি চার্জ (ঢাকা)");
    expect(textOf({}, "sum_delivery", { area: "" })).toBe("ডেলিভারি চার্জ");
    expect(textOf({ pack_saving: "Save {amount}!" }, "pack_saving", { amount: "৳5" })).toBe("Save ৳5!");
    expect(textOf({}, "thanks_heading", { shop: undefined })).toBe("");
  });

  it("replace a standard message from the server, and leave any other as it is", () => {
    const texts = { err_stock: "Too many" };
    expect(ownMessage(texts, quoteErrorText.insufficient_stock!)).toBe("Too many");
    expect(ownMessage(texts, "Orders are paused")).toBe("Orders are paused");
  });

  it("are saved with the page, only where they differ", () => {
    expect(withText({ sum_total: "x" }, "sum_total", LANDING_TEXTS.sum_total)).toEqual({});
    const saved = normalizeLandingConfig({ texts: { sum_total: " Total ", sum_offer: "", nope: "x", co_terms: 5 } });
    expect(saved.texts).toEqual({ sum_total: "Total", sum_offer: "" });
    expect(normalizeLandingConfig({}).texts).toEqual({});
    expect(cleanTexts([1])).toEqual({});
  });
});

it("the look of one label wins over the look of all labels, whichever was saved first", () => {
  const css = landingTypographyCss({ co_label_name: style("#111111", "center"), co_label: style("#222222") });
  expect(css.indexOf("#111111")).toBeGreaterThan(css.indexOf("#222222"));
  expect(css).toContain("display:block");
  expect(landingTypographyCss({ sum_total: style("#333333") })).toContain("[data-lp~=sum_total]");
  expect(landingTypographyCss({ made_up: style("#333333") })).toBe("");
});
