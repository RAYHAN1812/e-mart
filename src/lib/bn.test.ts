import { describe, expect, it } from "vitest";
import { bnDigits, bnNum } from "./bn";

describe("bangla formatting", () => {
  it("uses Bengali digits", () => {
    expect(bnNum(64)).toBe("৬৪");
    expect(bnNum(125000)).toBe("১,২৫,০০০");
    expect(bnDigits("SM-261209-00042")).toBe("SM-২৬১২০৯-০০০৪২");
  });
});
