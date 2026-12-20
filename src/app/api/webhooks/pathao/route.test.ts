import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { applyCourierUpdate } = vi.hoisted(() => ({ applyCourierUpdate: vi.fn() }));
vi.mock("@/lib/couriers/book", () => ({ applyCourierUpdate }));

import { POST } from "./route";

const SECRET = "event-secret-1";
const INTEGRATION = "integration-secret-2";
const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://example.test/api/webhooks/pathao", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const signed = { "x-pathao-signature": SECRET };
const delivered = {
  event: "order.delivered",
  consignment_id: "DL123",
  order_status: "Delivered",
  updated_at: "2026-12-20T06:00:00Z",
};

beforeEach(() => {
  vi.stubEnv("PATHAO_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("PATHAO_WEBHOOK_INTEGRATION_SECRET", INTEGRATION);
  applyCourierUpdate.mockReset().mockResolvedValue({ found: true, applied: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("Pathao webhook route", () => {
  it("answers the integration check with 202 and the integration secret header, without a signature", async () => {
    const t = Date.now();
    const res = await POST(req({ event: "webhook_integration" }));
    expect(res.status).toBe(202);
    expect(res.headers.get("X-Pathao-Merchant-Webhook-Integration-Secret")).toBe(INTEGRATION);
    expect(Date.now() - t).toBeLessThan(10_000);
    expect(applyCourierUpdate).not.toHaveBeenCalled();
  });

  it("sends the integration secret without stray whitespace from a pasted value", async () => {
    vi.stubEnv("PATHAO_WEBHOOK_INTEGRATION_SECRET", `  ${INTEGRATION}\n`);
    const res = await POST(req({ event: "webhook_integration" }));
    expect(res.headers.get("X-Pathao-Merchant-Webhook-Integration-Secret")).toBe(INTEGRATION);
  });

  it("never invents an integration secret when it is not configured", async () => {
    vi.stubEnv("PATHAO_WEBHOOK_INTEGRATION_SECRET", "");
    const res = await POST(req({ event: "webhook_integration" }));
    expect(res.status).toBe(503);
    expect(res.headers.get("X-Pathao-Merchant-Webhook-Integration-Secret")).toBeNull();
  });

  it("does not accept the event secret as the integration secret or the reverse", async () => {
    const res = await POST(req(delivered, { "x-pathao-signature": INTEGRATION }));
    expect(res.status).toBe(401);
  });

  it("applies a correctly signed delivery event", async () => {
    const res = await POST(req(delivered, signed));
    expect(res.status).toBe(202);
    expect(applyCourierUpdate).toHaveBeenCalledWith(
      "pathao",
      "DL123",
      "delivered",
      expect.objectContaining({ consignment_id: "DL123" }),
      expect.objectContaining({ occurredAt: "2026-12-20T06:00:00.000Z" }),
    );
  });

  it("rejects missing and wrong signatures", async () => {
    expect((await POST(req(delivered))).status).toBe(401);
    expect((await POST(req(delivered, { "x-pathao-signature": "nope" }))).status).toBe(401);
    expect(applyCourierUpdate).not.toHaveBeenCalled();
  });

  it("rejects malformed and oversized bodies", async () => {
    expect((await POST(req("not json", signed))).status).toBe(400);
    expect((await POST(req("[1,2]", signed))).status).toBe(400);
    expect((await POST(req("", signed))).status).toBe(400);
    expect((await POST(req("x".repeat(300_000), signed))).status).toBe(400);
  });

  it("acknowledges events without a consignment and leaves orders alone", async () => {
    const res = await POST(req({ event: "order.created" }, signed));
    expect(res.status).toBe(202);
    expect(applyCourierUpdate).not.toHaveBeenCalled();
  });

  it("answers 500 when the database write fails so Pathao retries", async () => {
    applyCourierUpdate.mockRejectedValueOnce(new Error("db down"));
    expect((await POST(req(delivered, signed))).status).toBe(500);
  });

  it("passes a retried identical event on each time; the shipment layer dedupes it", async () => {
    await POST(req(delivered, signed));
    await POST(req(delivered, signed));
    expect(applyCourierUpdate).toHaveBeenCalledTimes(2);
    expect(applyCourierUpdate.mock.calls[0][3]).toEqual(applyCourierUpdate.mock.calls[1][3]);
  });
});
