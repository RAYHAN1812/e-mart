import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { applyCourierUpdate, recordCourierNote } = vi.hoisted(() => ({
  applyCourierUpdate: vi.fn(),
  recordCourierNote: vi.fn(),
}));
vi.mock("@/lib/couriers/book", () => ({ applyCourierUpdate, recordCourierNote }));

import { POST } from "./route";

const TOKEN = "test-token_123";
const sign = (body: string, token = TOKEN) => createHmac("sha256", token).update(body).digest("hex");

function request(body: string, headers: Record<string, string | null> = {}) {
  const h: Record<string, string> = {
    "content-type": "application/json",
    authorization: `Bearer ${TOKEN}`,
    "x-signature": sign(body),
  };
  for (const [k, v] of Object.entries(headers)) {
    if (v === null) delete h[k];
    else h[k] = v;
  }
  return new Request("https://example.test/api/webhooks/steadfast", { method: "POST", headers: h, body });
}

const delivered = JSON.stringify({
  notification_type: "delivery_status",
  consignment_id: 12345,
  status: "delivered",
  updated_at: "2026-12-19T06:00:00Z",
});

beforeEach(() => {
  vi.stubEnv("STEADFAST_WEBHOOK_TOKEN", TOKEN);
  applyCourierUpdate.mockReset().mockResolvedValue({ found: true, applied: true });
  recordCourierNote.mockReset().mockResolvedValue({ found: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("Steadfast webhook route", () => {
  it("accepts a correctly signed delivery update and passes it on", async () => {
    const res = await POST(request(delivered, { "idempotency-key": "evt-1" }));
    expect(res.status).toBe(200);
    expect(applyCourierUpdate).toHaveBeenCalledWith(
      "steadfast",
      "12345",
      "delivered",
      expect.objectContaining({ consignment_id: 12345 }),
      expect.objectContaining({ idempotencyKey: "evt-1", occurredAt: "2026-12-19T06:00:00.000Z" }),
    );
  });

  it("rejects a missing signature, a wrong signature and a signature for another body", async () => {
    expect((await POST(request(delivered, { "x-signature": null }))).status).toBe(401);
    expect((await POST(request(delivered, { "x-signature": "0".repeat(64) }))).status).toBe(401);
    expect((await POST(request(delivered, { "x-signature": "not-hex" }))).status).toBe(401);
    expect((await POST(request(delivered, { "x-signature": sign("{}") }))).status).toBe(401);
    expect((await POST(request(delivered, { "x-signature": sign(delivered, "other-token") }))).status).toBe(401);
    expect(applyCourierUpdate).not.toHaveBeenCalled();
  });

  it("rejects a wrong or missing Bearer token, and everything when no token is configured", async () => {
    expect((await POST(request(delivered, { authorization: "Bearer nope" }))).status).toBe(401);
    expect((await POST(request(delivered, { authorization: null }))).status).toBe(401);
    vi.stubEnv("STEADFAST_WEBHOOK_TOKEN", "");
    expect((await POST(request(delivered))).status).toBe(401);
    expect(applyCourierUpdate).not.toHaveBeenCalled();
  });

  it("answers 400 for payloads that are signed but invalid", async () => {
    const notJson = "not json";
    expect((await POST(request(notJson))).status).toBe(400);
    const noCid = JSON.stringify({ notification_type: "delivery_status", status: "delivered" });
    expect((await POST(request(noCid))).status).toBe(400);
  });

  it("acknowledges unsupported events without touching shipments", async () => {
    const body = JSON.stringify({ notification_type: "payment_request", consignment_id: 1, status: "delivered" });
    const res = await POST(request(body));
    expect(res.status).toBe(200);
    expect(applyCourierUpdate).not.toHaveBeenCalled();
    expect(recordCourierNote).not.toHaveBeenCalled();
  });

  it("records tracking messages as history notes", async () => {
    const body = JSON.stringify({
      notification_type: "tracking_update",
      consignment_id: 7,
      tracking_message: "Rider assigned",
    });
    const res = await POST(request(body, { "idempotency-key": "t-1" }));
    expect(res.status).toBe(200);
    expect(recordCourierNote).toHaveBeenCalledWith(
      "steadfast",
      "7",
      expect.any(Object),
      expect.objectContaining({ description: "Rider assigned", idempotencyKey: "t-1" }),
    );
    expect(applyCourierUpdate).not.toHaveBeenCalled();
  });

  it("answers 500 when the update could not be saved, so Steadfast retries, without logging secrets", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    applyCourierUpdate.mockRejectedValue(new Error("shipment event not saved: connection reset"));
    const res = await POST(request(delivered));
    expect(res.status).toBe(500);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain(TOKEN);
    expect(logged).not.toContain(sign(delivered));
    log.mockRestore();
  });

  it("treats a retried event as safe: the same Idempotency-Key reaches the update both times", async () => {
    await POST(request(delivered, { "idempotency-key": "same" }));
    await POST(request(delivered, { "idempotency-key": "same" }));
    const keys = applyCourierUpdate.mock.calls.map((c) => c[4].idempotencyKey);
    expect(keys).toEqual(["same", "same"]);
  });
});
