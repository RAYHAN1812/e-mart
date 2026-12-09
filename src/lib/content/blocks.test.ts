import { describe, expect, it } from "vitest";
import { blocksToText, parseBlocks, textToBlocks } from "./blocks";

describe("parseBlocks", () => {
  it("keeps valid blocks and drops invalid ones", () => {
    const out = parseBlocks([
      { type: "heading", text: "Hi" },
      { type: "html", html: "<script>alert(1)</script>" },
      { type: "list", items: [] },
      { type: "faq", question: "Q?", answer: "A." },
    ]);
    expect(out).toEqual([
      { type: "heading", text: "Hi" },
      { type: "faq", question: "Q?", answer: "A." },
    ]);
  });
  it("returns nothing for non-arrays", () => {
    expect(parseBlocks({ type: "heading" })).toEqual([]);
    expect(parseBlocks(null)).toEqual([]);
  });
});

describe("text format", () => {
  const text = "Intro line one\nline two\n\n## Delivery\n\n- Fast\n- Cheap\n\nQ: Can I return?\nA: Yes, within 7 days.";
  it("parses headings, lists, FAQs and paragraphs", () => {
    expect(textToBlocks(text)).toEqual([
      { type: "paragraph", text: "Intro line one\nline two" },
      { type: "heading", text: "Delivery" },
      { type: "list", items: ["Fast", "Cheap"] },
      { type: "faq", question: "Can I return?", answer: "Yes, within 7 days." },
    ]);
  });
  it("round-trips", () => {
    expect(textToBlocks(blocksToText(textToBlocks(text)))).toEqual(textToBlocks(text));
  });
});
