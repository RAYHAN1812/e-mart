import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductCardRow } from "@/lib/catalog/types";

const shop = vi.hoisted(() => ({ listProducts: vi.fn(), getRelatedProducts: vi.fn(), getProductCardsByIds: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/catalog/queries", () => shop);

import { landingBlockProducts } from "./queries";

const card = (id: string, sold_count = 0, available = 5) => ({ id, sold_count, available }) as ProductCardRow;
const block = (product_source: "featured" | "best" | "newest" | "related" | "sale" | "picked", product_limit = 4) => ({
  product_source,
  product_limit,
  product_ids: ["x", "y", "z"],
});
const page = { id: "own", categoryId: "cat" };
const ids = async (...a: Parameters<typeof landingBlockProducts>) =>
  (await landingBlockProducts(...a)).map((p) => p.id);

beforeEach(() => {
  vi.clearAllMocks();
  shop.listProducts.mockResolvedValue({ items: [card("a", 9), card("b", 2), card("c")] });
  shop.getRelatedProducts.mockResolvedValue([card("r1"), card("r2", 0, 0), card("r3")]);
  shop.getProductCardsByIds.mockResolvedValue([card("x"), card("y", 0, 0), card("z")]);
});

describe("product blocks of a landing page", () => {
  it("call a product a best seller only when it really sold", async () => {
    expect(await ids(block("best"), page)).toEqual(["a", "b"]);
    shop.listProducts.mockResolvedValue({ items: [card("c")] });
    expect(await ids(block("best"), page)).toEqual([]);
  });

  it("ask the shop only for products in stock, without the page's own product", async () => {
    for (const [source, filter] of [
      ["featured", { featured: true }],
      ["best", { sort: "best" }],
      ["newest", { sort: "newest" }],
      ["sale", { onSale: true, sort: "discount" }],
    ] as const) {
      await landingBlockProducts(block(source, 40), page);
      expect(shop.listProducts).toHaveBeenLastCalledWith({
        ...filter,
        inStock: true,
        perPage: 12,
        excludeIds: ["own"],
      });
    }
  });

  it("leave sold-out products out of related and hand-picked blocks, and keep to the number asked for", async () => {
    expect(await ids(block("related"), page)).toEqual(["r1", "r3"]);
    expect(await ids(block("related"), null)).toEqual([]);
    expect(await ids(block("picked"), page)).toEqual(["x", "z"]);
    expect(await ids(block("picked", 1), page)).toEqual(["x"]);
  });
});
