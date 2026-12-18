import { describe, expect, it } from "vitest";
import { countWords, parseRichText, sanitizeRichText, stripRichText } from "./rich-text";

describe("landing rich text utilities", () => {
  it("strips dangerous script and event handlers while keeping safe formatting", () => {
    const dirty =
      '<script>alert(1)</script><p onclick="evil()" style="color:#ff0000;position:fixed"><b>হ্যালো</b> <i>World</i></p><img src=x onerror=alert(2)>';
    const clean = sanitizeRichText(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("position:fixed");
    expect(clean).toContain("color:#FF0000");
    expect(clean).toContain("<b>হ্যালো</b>");
    expect(clean).toContain("<i>World</i>");
  });

  it("extracts plain text and counts English + Bangla words", () => {
    const html = '<p><b>প্রিমিয়াম</b> Hand Gloves <span style="color:#006B43">Offer</span></p>';
    expect(stripRichText(html)).toBe("প্রিমিয়াম Hand Gloves Offer");
    expect(countWords(html)).toBe(4);
  });

  it("parses rgb colors and font color attributes safely into hex", () => {
    const nodes = parseRichText('<font color="rgb(0, 107, 67)">Green</font>');
    expect(nodes).toEqual([
      {
        type: "element",
        tag: "span",
        color: "#006B43",
        children: [{ type: "text", value: "Green" }],
      },
    ]);
  });

  it("returns empty string when input only contains empty or stripped tags", () => {
    expect(sanitizeRichText("<script>bad()</script><p>   </p>")).toBe("");
  });
});
