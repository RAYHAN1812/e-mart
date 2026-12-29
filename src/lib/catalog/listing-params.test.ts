import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { filterSchema } from "./filters";
import { listingParams } from "./listing-params";

describe("lists that are saved whole", () => {
  it("knows every parameter a list reads from the address", () => {
    expect([...listingParams].sort()).toEqual(Object.keys(filterSchema.shape).sort());
  });

  it("covers only all products and the categories, and only without a filter, an order or a page number", async () => {
    const rules = await nextConfig.rewrites!();
    const saved = (Array.isArray(rules) ? rules : (rules.beforeFiles ?? [])).filter((r) => r.source !== "/");
    expect(saved.map((r) => [r.source, r.destination])).toEqual([
      ["/products", "/list/products"],
      ["/c/:slug", "/list/c/:slug"],
    ]);
    for (const r of saved) {
      expect(r.has).toBeUndefined();
      expect(r.missing).toEqual(listingParams.map((key) => ({ type: "query", key })));
    }
  });
});
