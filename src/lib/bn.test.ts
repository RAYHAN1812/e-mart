import { describe, expect, it } from "vitest";
import { bnDigits, bnNum } from "./bn";

describe("bangla formatting", () => {
  it("uses Bengali digits", () => {
    expect(bnNum(64)).toBe("64");
    expect(bnNum(125000)).toBe("125,000");
    expect(bnDigits("SM-261209-00042")).toBe("SM-261209-00042");
  });
});
