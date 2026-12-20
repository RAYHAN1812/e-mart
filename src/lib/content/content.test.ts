import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
import { slotText } from "./get";
import { parseContentDoc } from "./schema";
import { slotCss } from "./slots";

describe("site content slots", () => {
  it("keeps defaults, hides, and drops unknown or empty values", () => {
    const r = parseContentDoc({
      "checkout.heading": { text: "  অর্ডার সম্পন্ন করুন  ", sizeDesktop: 40 },
      "product.notice": { text: "" },
      "not.a.slot": { text: "x" },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.doc)).toEqual(["checkout.heading"]);
    expect(slotText(r.doc, "checkout.heading")).toBe("অর্ডার সম্পন্ন করুন");
    expect(slotText(r.doc, "track.heading")).toBe("Track your order");
    expect(slotText(r.doc, "product.notice")).toBeNull();
    expect(slotText({ "track.heading": { hidden: true } }, "track.heading")).toBeNull();
  });

  it("rejects out-of-range sizes, bad colours and over-long text", () => {
    expect(parseContentDoc({ "checkout.heading": { sizeDesktop: 500 } }).ok).toBe(false);
    expect(parseContentDoc({ "checkout.heading": { color: "red; background:url(x)" } }).ok).toBe(false);
    expect(parseContentDoc({ "checkout.heading": { text: "x".repeat(200) } }).ok).toBe(false);
  });

  it("builds CSS only from validated numbers, enums and hex colours", () => {
    const css = slotCss("checkout.heading", {
      sizeMobile: 20,
      sizeDesktop: 32,
      weight: 700,
      color: "#006B43",
      align: "center",
    });
    expect(css).toContain(".cs-checkout-heading{font-size:20px;font-weight:700;color:#006B43;text-align:center}");
    expect(css).toContain("@media(min-width:1024px){.cs-checkout-heading{font-size:32px}}");
    expect(slotCss("a.b", undefined)).toBe("");
  });
});
