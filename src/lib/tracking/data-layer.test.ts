// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { grantConsent, initConsent, sumValue, takaOf, track, trackOrderStart } from "./data-layer";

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
      items: [{ ...item, index: 0 }],
      content_type: "product",
      content_ids: ["p1"],
      contents: [{ id: "p1", quantity: 2, item_price: 150 }],
      num_items: 2,
      content_name: "Thing",
      content_category: "",
    });
    expect(e.source).toBe("store");
    expect(e.event_id).toBe("order_SM-2");
    expect(e.event_time).toBeCloseTo(Date.now() / 1000, -1);
    expect(Object.keys(e).sort()).toEqual(["ecommerce", "event", "event_id", "event_time", "source"]);
  });

  it("carries the coupon, delivery zone and list name where they belong, and nothing empty elsewhere", () => {
    const sent = (name: string) => (window as W).dataLayer!.find((e) => e.event === name)!.ecommerce;
    track("begin_checkout", [item, item], { key: "std1", coupon: "EID" });
    track("add_shipping_info", [item], { key: "std2", shipping_tier: "Dhaka city" });
    track("view_item_list", [item], { key: "std3", list: { id: "offers", name: "/offers" } });
    expect(sent("begin_checkout")).toMatchObject({ coupon: "EID", items: [{ index: 0 }, { index: 1 }] });
    expect(sent("add_shipping_info")).toMatchObject({ shipping_tier: "Dhaka city" });
    expect(sent("add_shipping_info")).not.toHaveProperty("coupon");
    expect(sent("view_item_list")).toMatchObject({ item_list_id: "offers", item_list_name: "/offers" });
  });

  it("says store as the source of every event", () => {
    history.replaceState(null, "", "/lp/eid-offer?utm_source=facebook");
    track("view_item", [item], { key: "src" });
    history.replaceState(null, "", "/");
    expect((window as W).dataLayer!.find((e) => e.event === "view_item")).toMatchObject({ source: "store" });
  });

  it("knows a sale by its order number alone, so an order staff changed is not sent again", async () => {
    const sales = () => (window as W).dataLayer!.filter((e) => e.event === "purchase");
    track("purchase", [item], { transaction_id: "9001", value: 300, persist: true });
    track("purchase", [{ ...item, quantity: 5 }], { transaction_id: "9001", value: 750, persist: true, key: "other" });
    vi.resetModules();
    const fresh = await import("./data-layer");
    fresh.track("purchase", [{ ...item, item_id: "p2" }], { transaction_id: "9001", persist: true });
    expect(sales()).toHaveLength(1);
    fresh.track("purchase", [item], { transaction_id: "9002", persist: true });
    expect(sales()).toHaveLength(2);
  });

  it("carries ready-made product values on every event, so the container needs no script of its own", () => {
    const two = [
      { item_id: "101", item_name: "Lamp", item_category: "Home", price: 150, quantity: 2 },
      { item_id: "102", item_name: "Pan", item_category: "Home", price: 80, quantity: 1 },
    ];
    for (const event of ["view_item", "add_to_cart", "begin_checkout", "purchase"] as const) {
      track(event, two, { key: `ready:${event}`, transaction_id: event === "purchase" ? "9003" : undefined });
      const sent = (window as W).dataLayer!.findLast((e) => e.event === event)!;
      expect(sent.ecommerce).toMatchObject({
        content_ids: ["101", "102"],
        contents: [
          { id: "101", quantity: 2, item_price: 150 },
          { id: "102", quantity: 1, item_price: 80 },
        ],
        num_items: 3,
        content_name: "Lamp, Pan",
        content_category: "Home",
      });
    }
  });

  it("counts an impatient double press of an order button once, and a later one again", () => {
    vi.useFakeTimers();
    const adds = () => (window as W).dataLayer!.filter((e) => e.event === "add_to_cart").length;
    trackOrderStart(item);
    vi.advanceTimersByTime(400);
    trackOrderStart(item);
    expect(adds()).toBe(1);
    trackOrderStart({ ...item, item_id: "p2" });
    expect(adds()).toBe(2);
    vi.advanceTimersByTime(5000);
    trackOrderStart({ ...item, item_id: "p2" });
    expect(adds()).toBe(3);
    vi.useRealTimers();
  });

  it("puts the customer in every purchase, whatever was saved about cookies, and takes them out again", () => {
    const customer = { first_name: "A", last_name: "B C", phone: "+8801873291912", country: "bd", address: "Chadpur" };
    const entries = () => (window as W).dataLayer!;
    const allowed = window as unknown as { __smConsent?: string };
    const before = allowed.__smConsent;
    for (const [n, state] of [
      ["6257", undefined],
      ["6258", "denied"],
      ["6259", "granted"],
    ] as const) {
      localStorage.clear();
      allowed.__smConsent = state;
      track("purchase", [{ ...item, item_id: "123" }], { transaction_id: n, key: `c${n}`, customer });
      const sale = entries().find(
        (e) => (e.ecommerce as { transaction_id?: unknown } | null)?.transaction_id === Number(n),
      )!;
      expect(sale.user_data).toEqual(customer);
      expect((sale.ecommerce as { items: { item_id: unknown }[] }).items[0]!.item_id).toBe(123);
      expect(entries().at(-1)).toEqual({ user_data: null });
    }
    track("view_item", [item], { key: "cv", customer });
    expect(entries().at(-1)).not.toHaveProperty("user_data");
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

it("gives every event its own id, so ad tools can match browser and server", () => {
  (window as W).dataLayer = [];
  track("add_to_cart", [item], { key: "a1" });
  track("add_to_cart", [item], { key: "a2" });
  const ids = (window as W).dataLayer!.filter((e) => e.event === "add_to_cart").map((e) => e.event_id);
  expect(new Set(ids).size).toBe(2);
  expect(ids.every((x) => typeof x === "string" && x.length > 5)).toBe(true);
});
