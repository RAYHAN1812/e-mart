import { describe, expect, it } from "vitest";
import { parseBlocks } from "./blocks";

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
