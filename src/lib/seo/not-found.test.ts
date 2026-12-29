import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookupFor, topLevelRoutes } from "./not-found";

describe("lookupFor", () => {
  it("checks catalog slugs", () => {
    expect(lookupFor("/product/abc")).toEqual({ table: "products", slug: "abc" });
    expect(lookupFor("/c/%E0%A6%95")).toEqual({ table: "categories", slug: "ক" });
    expect(lookupFor("/products")).toBeNull();
    expect(lookupFor("/about")).toBeNull();
    expect(lookupFor("/cart")).toBeNull();
    expect(lookupFor("/nope")).toBe("missing");
  });
  it("knows every top-level route folder", () => {
    const dirs = [
      ...readdirSync("src/app", { withFileTypes: true }),
      ...readdirSync("src/app/(store)", { withFileTypes: true }),
    ]
      .filter((d) => d.isDirectory() && !d.name.startsWith("(") && !d.name.startsWith("["))
      .map((d) => d.name)
      // Only holds /home/2 and so on, shown as /?page=2. There is no page at /home itself.
      // And /list holds the saved lists, shown at /products and /c/slug.
      .filter((d) => d !== "home" && d !== "list");
    for (const d of dirs) expect(topLevelRoutes.has(d), d).toBe(true);
    expect(lookupFor("/home")).toBe("missing");
    expect(lookupFor("/home/2")).toBeNull();
    expect(lookupFor("/list/products")).toBe("missing");
    expect(lookupFor("/list/c/abc")).toBe("missing");
  });
});
