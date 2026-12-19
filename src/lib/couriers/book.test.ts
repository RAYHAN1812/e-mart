import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn() }));

type Result = { data?: unknown; error?: { code?: string; message: string } | null };
const state = {
  shipment: { data: null, error: null } as Result,
  upsert: vi.fn<(row: Record<string, unknown>) => Result>(() => ({ error: null })),
  update: vi.fn<() => Result>(() => ({ error: null })),
  rpc: vi.fn<() => Result>(() => ({ error: null })),
};

function table(name: string) {
  if (name === "shipments") {
    return {
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => state.shipment }) }) }),
      update: () => ({ eq: async () => state.update() }),
    };
  }
  return { upsert: async (row: Record<string, unknown>) => state.upsert(row) };
}
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ from: table, rpc: async () => state.rpc() }),
}));

import { applyCourierUpdate, recordCourierNote } from "./book";

const shipment = {
  id: "s1",
  order_id: "o1",
  status: "in_review",
  last_synced_at: null,
  orders: { status: "shipped" },
};

beforeEach(() => {
  state.shipment = { data: shipment, error: null };
  state.upsert.mockReset().mockReturnValue({ error: null });
  state.update.mockReset().mockReturnValue({ error: null });
  state.rpc.mockReset().mockReturnValue({ error: null });
});

describe("applyCourierUpdate", () => {
  it("stores the Idempotency-Key as the event key and applies the status", async () => {
    const r = await applyCourierUpdate("steadfast", "1", "in_transit", { a: 1 }, { idempotencyKey: "k1" });
    expect(r).toEqual({ found: true, applied: true });
    expect(state.upsert.mock.calls[0][0]).toMatchObject({ event_key: "idem:k1", status: "in_transit" });
  });

  it("does not create a second history row for a retry: the same key is sent again and ignored by the database", async () => {
    await applyCourierUpdate("steadfast", "1", "in_transit", { a: 1 }, { idempotencyKey: "k1" });
    await applyCourierUpdate("steadfast", "1", "in_transit", { a: 1 }, { idempotencyKey: "k1" });
    const keys = state.upsert.mock.calls.map((c) => c[0].event_key);
    expect(keys).toEqual(["idem:k1", "idem:k1"]);
  });

  it("throws when the event cannot be saved, so the webhook answers 5xx", async () => {
    state.upsert.mockReturnValue({ error: { code: "08006", message: "connection failure" } });
    await expect(applyCourierUpdate("steadfast", "1", "in_transit", {})).rejects.toThrow("not saved");
  });

  it("falls back to the old history key only when the column is missing", async () => {
    state.upsert.mockReturnValueOnce({ error: { code: "42703", message: 'column "event_key" does not exist' } });
    await expect(applyCourierUpdate("steadfast", "1", "in_transit", {})).resolves.toMatchObject({ applied: true });
    expect(state.upsert).toHaveBeenCalledTimes(2);
  });

  it("throws when the shipment or order update fails", async () => {
    state.update.mockReturnValue({ error: { code: "08006", message: "down" } });
    await expect(applyCourierUpdate("steadfast", "1", "in_transit", {})).rejects.toThrow("not updated");
    state.update.mockReturnValue({ error: null });
    state.rpc.mockReturnValue({ error: { message: "rpc failed" } });
    await expect(applyCourierUpdate("steadfast", "1", "delivered", {})).rejects.toThrow("order status");
  });

  it("ignores stale updates without changing the shipment, and reports unknown consignments", async () => {
    state.shipment = { data: { ...shipment, status: "delivered" }, error: null };
    expect(await applyCourierUpdate("steadfast", "1", "in_transit", {})).toEqual({ found: true, applied: false });
    state.shipment = { data: null, error: null };
    expect(await applyCourierUpdate("steadfast", "9", "delivered", {})).toEqual({ found: false, applied: false });
  });
});

describe("recordCourierNote", () => {
  it("saves a tracking message under the shipment's current status", async () => {
    await recordCourierNote("steadfast", "1", { m: 1 }, { description: "Rider assigned", idempotencyKey: "t1" });
    expect(state.upsert.mock.calls[0][0]).toMatchObject({
      status: "in_review",
      description: "Rider assigned",
      event_key: "idem:t1",
    });
  });

  it("throws when saving fails", async () => {
    state.upsert.mockReturnValue({ error: { message: "down" } });
    await expect(recordCourierNote("steadfast", "1", {}, { description: "x" })).rejects.toThrow("not saved");
  });
});
