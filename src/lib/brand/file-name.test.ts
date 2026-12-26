import { describe, expect, it } from "vitest";
import { fileSlug } from "./file-name";

describe("fileSlug", () => {
  it("makes a plain file-name start from a store name", () => {
    expect(fileSlug("My Store")).toBe("my-store");
    expect(fileSlug("  Shop & Co.  ")).toBe("shop-co");
  });
  it("never returns an empty name", () => {
    expect(fileSlug("!!!")).toBe("store");
  });
});
