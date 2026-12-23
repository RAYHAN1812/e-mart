import { describe, expect, it } from "vitest";
import { checkoutProgress } from "./status";

const d = (over: Partial<Parameters<typeof checkoutProgress>[0]> = {}) => ({
  customer_name: "Test Person",
  phone: "01700000000",
  address_line: "House 1, Road 2",
  items: [{}],
  ...over,
});

describe("checkoutProgress", () => {
  it("has nothing missing when everything was filled in", () => {
    expect(checkoutProgress(d())).toEqual({ done: 4, total: 4, missing: [] });
  });
  it("names what staff still have to ask for", () => {
    expect(checkoutProgress(d({ customer_name: null, phone: null })).missing).toEqual(["name", "mobile number"]);
    expect(checkoutProgress(d({ phone: "0170000", address_line: "Hou" })).missing).toEqual([
      "complete mobile number",
      "full address",
    ]);
    expect(checkoutProgress(d({ address_line: null, items: [] })).missing).toEqual(["address", "product"]);
  });
});
