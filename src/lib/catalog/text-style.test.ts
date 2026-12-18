import { describe, expect, it } from "vitest";
import { buttonStyleCss, cleanStyles, styleCss } from "./text-style";

describe("cleanStyles", () => {
  it("keeps valid values including text and bg color and clamps the size", () => {
    expect(
      cleanStyles({
        name: { text: "  নতুন নাম — ১ পিস  ", size: 99, color: "#006B43", bg: "#FEF08A", align: "center", bold: true },
        package_heading: { text: "প্যাকেজ বাছুন", size: 18, color: "#112233" },
        order_button: { text: "এখনই অর্ডার করুন", bg: "#FF7900", color: "#1A1A1A", bold: true },
        price: { text: "should be ignored", size: 28, color: "#006B43" },
      }),
    ).toEqual({
      name: { text: "নতুন নাম — ১ পিস", size: 48, color: "#006B43", bg: "#FEF08A", align: "center", bold: true },
      package_heading: { text: "প্যাকেজ বাছুন", size: 18, color: "#112233" },
      order_button: { text: "এখনই অর্ডার করুন", bg: "#FF7900", color: "#1A1A1A", bold: true },
      price: { size: 28, color: "#006B43" },
    });
  });
  it("drops unknown keys, bad colours, disallowed bg, and bad alignments", () => {
    expect(
      cleanStyles({
        other: { size: 20 },
        name: { color: "red; background:url(x)", bg: "javascript:alert(1)", align: "justify", text: "   " },
        whatsapp_label: { bg: "#000000", align: "center" },
      }),
    ).toEqual({});
    expect(cleanStyles(null)).toEqual({});
    expect(cleanStyles("x")).toEqual({});
  });
  it("turns a style into CSS", () => {
    expect(styleCss({ size: 20, color: "#112233", bg: "#F0FDF4", bold: true })).toEqual({
      fontSize: "20px",
      lineHeight: 1.4,
      color: "#112233",
      backgroundColor: "#F0FDF4",
      padding: "0.25rem 0.6rem",
      borderRadius: "0.5rem",
      fontWeight: 700,
    });
    expect(buttonStyleCss({ size: 16, color: "#FFFFFF", bg: "#006B43", align: "left", bold: false })).toEqual({
      fontSize: "16px",
      lineHeight: 1.3,
      color: "#FFFFFF",
      backgroundColor: "#006B43",
      justifyContent: "flex-start",
      fontWeight: 400,
    });
    expect(styleCss(undefined)).toBeUndefined();
    expect(buttonStyleCss(undefined)).toBeUndefined();
  });
});
