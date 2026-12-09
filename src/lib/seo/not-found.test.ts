import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookupFor, topLevelRoutes } from "./not-found";

describe("lookupFor", () => {
  it("checks catalog slugs", () => {
    expect(lookupFor("/products/abc")).toEqual({ table: "products", slug: "abc" });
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
      .map((d) => d.name);
    for (const d of dirs) expect(topLevelRoutes.has(d), d).toBe(true);
  });
});
