import { describe, expect, it } from "vitest";
import { isIndexable } from "./indexable";

describe("isIndexable", () => {
  it("allows a live https address", () => {
    expect(isIndexable("https://sadidmartbd.com", undefined)).toBe(true);
    expect(isIndexable("https://www.other-shop.com", "true")).toBe(true);
  });
  it("keeps preview, local and plain http copies out", () => {
    expect(isIndexable("http://localhost:3000", undefined)).toBe(false);
    expect(isIndexable("https://sadid-mart-git-x.vercel.app", undefined)).toBe(false);
    expect(isIndexable("http://shop.example", undefined)).toBe(false);
    expect(isIndexable("not a url", undefined)).toBe(false);
  });
  it("lets a staging store switch indexing off", () => {
    expect(isIndexable("https://staging.example.com", "false")).toBe(false);
    expect(isIndexable("https://staging.example.com", " FALSE ")).toBe(false);
  });
});
