import { describe, expect, it } from "vitest";
import { FIRST_SKU, moveSkus, nextSku, packSku } from "./sku";

describe("nextSku", () => {
  it("keeps each shop's own letters and counts on from its highest number", () => {
    expect(nextSku(["FS2", "FS118", "FS118-3", "PROD-2", "SKU-89"])).toBe("FS119");
    expect(nextSku(["MHM-123", "MHM-9", "MHM-17-2"])).toBe("MHM-124");
    expect(nextSku(["kcs-118", "KCS-7"])).toBe("KCS-119");
  });
  it("skips odd SKUs and higher numbers of a series that is hardly used", () => {
    expect(nextSku(["THT-1", "THT-118", "PROD-.506", "STAINLESS-STEEL-BOX-450--1", "SKU-900"])).toBe("THT-119");
  });
  it("starts somewhere in an empty shop", () => expect(nextSku([])).toBe(FIRST_SKU));
});

it("numbers packages after the first and skips what is taken", () => {
  expect(packSku("FS119", ["FS119"])).toBe("FS119-2");
  expect(packSku("FS119", ["FS119", "fs119-2", "OWN"])).toBe("FS119-3");
});

it("moves only the SKUs that start with the taken number", () => {
  const skus = moveSkus([{ sku: "FS119" }, { sku: "FS119-2" }, { sku: "FS1190" }, { sku: "OWN" }], "FS119", "FS120");
  expect(skus.map((v) => v.sku)).toEqual(["FS120", "FS120-2", "FS1190", "OWN"]);
});
