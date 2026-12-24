// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { grantConsent, initConsent, sumValue, takaOf, track } from "./data-layer";

type W = Window & { dataLayer?: Record<string, unknown>[] };
const item = { item_id: "p1", item_name: "Thing", price: 150, quantity: 2 };

describe("track", () => {
  beforeEach(() => {
    (window as W).dataLayer = [];
    localStorage.clear();
  });

  it("pushes a BDT ecommerce event once per key", () => {
    track("view_item", [item], { key: "v1" });
    track("view_item", [item], { key: "v1" });
    const events = (window as W).dataLayer!.filter((e) => e.event === "view_item");
    expect(events).toHaveLength(1);
    const ec = events[0].ecommerce as { currency: string; value: number };
    expect(ec.currency).toBe("BDT");
    expect(ec.value).toBe(300);
  });

  it("fires a purchase only once for the same order, even after a reload", async () => {
    track("purchase", [item], { transaction_id: "SM-1", persist: true, key: "purchase:SM-1" });
    expect((window as W).dataLayer!.filter((e) => e.event === "purchase")).toHaveLength(1);
    // A reload loses the in-page memory (fresh module) but keeps localStorage.
    vi.resetModules();
    const fresh = await import("./data-layer");
    fresh.track("purchase", [item], { transaction_id: "SM-1", persist: true, key: "purchase:SM-1" });
    expect((window as W).dataLayer!.filter((e) => e.event === "purchase")).toHaveLength(1);
  });

  it("sends a purchase in the owner's exact format, also from a landing page", () => {
    history.replaceState(null, "", "/lp/eid-offer");
    track("purchase", [item], { transaction_id: "SM-2", value: 300, shipping: 70, key: "p2" });
    history.replaceState(null, "", "/");
    const e = (window as W).dataLayer!.find((x) => x.event === "purchase")!;
    expect(e.ecommerce).toEqual({
      currency: "BDT",
      value: 300,
      transaction_id: "SM-2",
      shipping: 70,
      tax: 0,
      items: [item],
    });
    expect(e.source).toBe("store");
    expect(Object.keys(e).sort()).toEqual(["ecommerce", "event", "source"]);
  });

  it("sends the whole purchase in the agreed form, with nothing about the customer", () => {
    const allowed = window as unknown as { __smConsent?: string };
    const before = allowed.__smConsent;
    allowed.__smConsent = "granted";
    localStorage.setItem("sm_consent_customer", "granted"); // left by the message that named the customer's details
    const sold = {
      item_id: "123",
      item_name: "Lamp",
      item_variant: "White",
      item_category: "Home",
      price: 450,
      quantity: 2,
      discount: 25,
    };
    const start = (window as W).dataLayer!.length;
    const customer = { first_name: "Rahim", phone: "+8801873291912", email: "a@b.co", address: "Chadpur" };
    const extra = { transaction_id: "6259", value: 900, shipping: 70, key: "c6259", token: "secret", customer };
    track("purchase", [sold], extra);
    expect((window as W).dataLayer!.slice(start)).toEqual([
      { ecommerce: null },
      {
        event: "purchase",
        source: "store",
        ecommerce: {
          currency: "BDT",
          value: 900,
          transaction_id: 6259,
          shipping: 70,
          tax: 0,
          items: [{ ...sold, item_id: 123 }],
        },
      },
    ]);
    allowed.__smConsent = before;
    localStorage.clear();
  });

  it("converts paisa to taka and sums lines without float drift", () => {
    expect(takaOf(12345)).toBe(123.45);
    expect(sumValue([{ ...item, price: 0.1, quantity: 3 }])).toBe(0.3);
  });
});

describe("consent", () => {
  type C = W & { __smConsent?: string };
  const commands = () =>
    (window as W)
      .dataLayer!.filter((e) => Object.prototype.toString.call(e) === "[object Arguments]")
      .map((e) => Array.from(e as unknown as ArrayLike<unknown>));

  beforeEach(() => {
    (window as W).dataLayer = [];
    delete (window as C).__smConsent;
    localStorage.clear();
  });

  it("starts denied, before the first event, and is granted once the visitor accepts", () => {
    track("view_item", [item], { key: "c1" });
    expect((window as W).dataLayer!.findIndex((e) => "event" in e)).toBeGreaterThan(0);
    grantConsent();
    grantConsent();
    // Google reads consent only from an `arguments` object; a plain array would be ignored.
    expect(commands().map(([a, b, c]) => [a, b, (c as Record<string, string>).analytics_storage])).toEqual([
      ["consent", "default", "denied"],
      ["consent", "update", "granted"],
    ]);
  });

  it("starts granted for someone who accepted on an earlier visit", () => {
    localStorage.setItem("sm_consent", "granted");
    initConsent();
    expect(commands()).toHaveLength(1);
    expect(commands()[0][2]).toMatchObject({ ad_storage: "granted", analytics_storage: "granted" });
  });
});

it("gives every event but the purchase its own id, so ad tools can match browser and server", () => {
  (window as W).dataLayer = [];
  track("add_to_cart", [item], { key: "a1" });
  track("add_to_cart", [item], { key: "a2" });
  const ids = (window as W).dataLayer!.filter((e) => e.event === "add_to_cart").map((e) => e.event_id);
  expect(new Set(ids).size).toBe(2);
  expect(ids.every((x) => typeof x === "string" && x.length > 5)).toBe(true);
});
