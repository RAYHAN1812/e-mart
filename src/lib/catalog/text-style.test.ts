import { describe, expect, it } from "vitest";
import { cleanStyles, styleCss } from "./text-style";

describe("cleanStyles", () => {
  it("keeps valid values and clamps the size", () => {
    expect(cleanStyles({ name: { size: 99, color: "#006B43", align: "center", bold: true } })).toEqual({
      name: { size: 48, color: "#006B43", align: "center", bold: true },
    });
  });
  it("drops unknown keys, bad colours and bad alignments", () => {
    expect(cleanStyles({ other: { size: 20 }, name: { color: "red; background:url(x)", align: "justify" } })).toEqual(
      {},
    );
    expect(cleanStyles(null)).toEqual({});
    expect(cleanStyles("x")).toEqual({});
  });
  it("turns a style into CSS", () => {
    expect(styleCss({ size: 20, color: "#112233", bold: true })).toEqual({
      fontSize: "20px",
      lineHeight: 1.35,
      color: "#112233",
      fontWeight: 700,
    });
    expect(styleCss(undefined)).toBeUndefined();
  });
});
