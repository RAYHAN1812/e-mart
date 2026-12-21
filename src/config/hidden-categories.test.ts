import { describe, expect, it } from "vitest";
import { HIDDEN_CATEGORY_SLUGS, isHiddenCategory } from "./hidden-categories";

describe("hidden categories", () => {
  it("hides exactly the three requested slugs and nothing else", () => {
    expect([...HIDDEN_CATEGORY_SLUGS].sort()).toEqual(["baby-bibs", "camphor-balls", "file-organizers"]);
    expect(isHiddenCategory("baby-bibs")).toBe(true);
    expect(isHiddenCategory("kitchen")).toBe(false);
    expect(isHiddenCategory(undefined)).toBe(false);
  });
});
