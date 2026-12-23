import { describe, expect, it } from "vitest";
import { parseTypography, typographyCss } from "./catalog";

describe("the look of each kind of text", () => {
  it("keeps only listed fonts, numbers in range and real colours, so nothing else reaches the page's CSS", () => {
    const t = parseTypography({
      styles: {
        price: { color: "red;}body{display:none", sizeDesktop: 400, weight: 700, font: "evil" },
        heading: { sizeMobile: 20, align: "center" },
        unknown: { weight: 700 },
      },
    });
    expect(t.styles).toEqual({ price: { weight: 700 }, heading: { sizeMobile: 20, align: "center" } });
    expect(typographyCss(t)).not.toContain("display:none");
  });
  it("adds nothing while nothing was chosen", () => {
    expect(parseTypography(null)).toEqual({ bengali: null, english: null });
    expect(typographyCss(parseTypography(null))).toBe("");
  });
  it("puts phone and computer sizes in their own screen widths", () => {
    const css = typographyCss(parseTypography({ styles: { price: { sizeMobile: 20, sizeDesktop: 30 } } }));
    expect(css).toContain("@media(max-width:767.98px){.t-amount .t-price{font-size:20px}}");
    expect(css).toContain("@media(min-width:768px){.t-amount .t-price{font-size:30px}}");
  });
});
