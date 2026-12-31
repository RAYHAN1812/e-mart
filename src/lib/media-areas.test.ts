import { describe, expect, it } from "vitest";
import { isMediaArea, isStoredPath, MEDIA_AREAS, needsStill, type MediaArea } from "./media-areas";
import { reordered } from "./use-reorder";

describe("names of stored pictures", () => {
  it.each(["products/0303cfe5.png", "banners/a-b_c.JPG", "landing-pages/2026/x.webp", "brands/1.avif"])(
    "accepts %s",
    (path) => expect(isStoredPath(path)).toBe(true),
  );
  it.each([
    "",
    "photo.png",
    "/samples/a.png",
    "../banners/a.png",
    "products/../../a.png",
    "products/a.png/..",
    "https://example.com/a.png",
    "products/a.html",
    "products/a.png?x=1",
    "products/a b.png",
    "products\\a.png",
    "products/a.svg",
    `products/${"a".repeat(400)}.png`,
  ])("refuses %s", (path) => expect(isStoredPath(path)).toBe(false));
  it("knows its own areas only", () => {
    expect(isMediaArea("product")).toBe(true);
    for (const other of ["", "toString", "__proto__", null, 1]) expect(isMediaArea(other)).toBe(false);
  });
  it("wants still pictures for products only", () => {
    expect((Object.keys(MEDIA_AREAS) as MediaArea[]).filter(needsStill)).toEqual(["product"]);
  });
});

describe("a list in a new order", () => {
  it("takes one entry out and puts it back at another place", () => {
    expect(reordered(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(reordered(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(reordered(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});
