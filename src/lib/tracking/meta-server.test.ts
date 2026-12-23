import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { metaPayload, metaServerSetup, sendToMeta } = await import("./meta-server");
const visit = { eventId: "SM-1", url: "https://shop.test/lp/a", userAgent: "UA", fbp: "fb.1.1700000000000.12345" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Meta Conversions API", () => {
  it("is off, and sends nothing, without both the pixel id and the token", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1234567890");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN", "");
    expect(metaServerSetup()).toBeNull();
    expect(await sendToMeta(metaPayload("view_item", visit, [], null, 0))).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends the browser's event id and BDT amounts, and nothing about the customer", async () => {
    const fetcher = vi.fn(async (..._: [string, RequestInit]) => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1234567890");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN", "t".repeat(40));
    const sale = { value: 590, orderId: "SM-1" };
    expect(await sendToMeta(metaPayload("purchase", visit, [{ item_id: "p1", quantity: 2 }], sale, 5000))).toBe(true);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).not.toContain("tttt");
    const [event] = JSON.parse(String(init.body)).data;
    expect(event).toMatchObject({
      event_name: "Purchase",
      event_id: "SM-1",
      event_time: 5,
      custom_data: { currency: "BDT", value: 590, order_id: "SM-1" },
    });
    expect(Object.keys(event.user_data).sort()).toEqual(["client_user_agent", "fbp"]);
  });
});
