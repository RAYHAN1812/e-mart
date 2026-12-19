import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { courierEventKey } from "./event-key";
import { buildPathaoPayload, orderStatusForPathao, verifyPathaoWebhook } from "./pathao";
import {
  buildCreatePayload,
  createSteadfastOrder,
  credentialFingerprint,
  orderStatusForSteadfast,
  parseSteadfastWebhookPayload,
  steadfastBalance,
  steadfastDiagnostics,
  SteadfastError,
  toLocalPhone,
  verifySteadfastWebhook,
} from "./steadfast";

vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn() }));
import { shouldApplyShipmentStatus } from "./book";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Steadfast", () => {
  it("builds a payload in whole taka with a local phone number", () => {
    const p = buildCreatePayload({
      invoice: "SM-20261209-0001",
      name: " রহিম ",
      phone: "+8801712345678",
      address: "বাড়ি ১২,   ধানমন্ডি, ঢাকা",
      codPaisa: 106050,
    });
    expect(p).toMatchObject({
      recipient_name: "রহিম",
      recipient_phone: "01712345678",
      recipient_address: "বাড়ি ১২, ধানমন্ডি, ঢাকা",
      cod_amount: 1061,
      delivery_type: 0,
    });
  });

  it("rejects bad phones, invoices and negative amounts", () => {
    expect(() => toLocalPhone("01212345678")).toThrow(SteadfastError);
    expect(() =>
      buildCreatePayload({ invoice: "a b", name: "x", phone: "01712345678", address: "x", codPaisa: 0 }),
    ).toThrow();
    expect(() =>
      buildCreatePayload({ invoice: "A1", name: "x", phone: "01712345678", address: "x", codPaisa: -1 }),
    ).toThrow();
  });

  it("sends keys in headers and returns the consignment", async () => {
    vi.stubEnv("STEADFAST_API_KEY", "k");
    vi.stubEnv("STEADFAST_SECRET_KEY", "s");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 200,
          consignment: { consignment_id: 9, invoice: "A1", tracking_code: "T9", status: "in_review", cod_amount: 10 },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const c = await createSteadfastOrder({
      invoice: "A1",
      name: "x",
      phone: "01712345678",
      address: "Dhaka",
      codPaisa: 1000,
    });
    expect(c.tracking_code).toBe("T9");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://portal.packzy.com/api/v1/create_order");
    expect(init.headers).toMatchObject({ "Api-Key": "k", "Secret-Key": "s" });
  });

  it("shows Steadfast's own message on 401 instead of blaming the keys", async () => {
    vi.stubEnv("STEADFAST_API_KEY", "k");
    vi.stubEnv("STEADFAST_SECRET_KEY", "s");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Account is not active!" }), { status: 401 })),
    );
    const err = await createSteadfastOrder({
      invoice: "A1",
      name: "x",
      phone: "01712345678",
      address: "Dhaka",
      codPaisa: 0,
    }).catch((e) => e);
    expect(err.message).toContain("Account is not active!");
    expect(err.message).toContain("activate");
    expect(err.message).not.toMatch(/API key or secret key/);
  });

  it("falls back to the message when errors is empty, and uses the body status on HTTP 200", async () => {
    vi.stubEnv("STEADFAST_API_KEY", "k");
    vi.stubEnv("STEADFAST_SECRET_KEY", "s");
    const input = { invoice: "A1", name: "x", phone: "01712345678", address: "Dhaka", codPaisa: 0 };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 400, errors: {}, message: "Bad thing" }))),
    );
    expect((await createSteadfastOrder(input).catch((e) => e)).message).toContain("Bad thing");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 422 }))));
    const err = await createSteadfastOrder(input).catch((e) => e);
    expect(err.message).toContain("422");
    expect(err.message).not.toContain("200");
  });

  it("only adds the activation hint on a 401", async () => {
    vi.stubEnv("STEADFAST_API_KEY", "k");
    vi.stubEnv("STEADFAST_SECRET_KEY", "s");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Account is not active!" }), { status: 403 })),
    );
    const err = await createSteadfastOrder({
      invoice: "A1",
      name: "x",
      phone: "01712345678",
      address: "Dhaka",
      codPaisa: 0,
    }).catch((e) => e);
    expect(err.message).toContain("Account is not active!");
    expect(err.message).not.toContain("activate it");
  });

  it("surfaces validation errors from Steadfast", async () => {
    vi.stubEnv("STEADFAST_API_KEY", "k");
    vi.stubEnv("STEADFAST_SECRET_KEY", "s");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 400, errors: { invoice: ["The invoice has already been taken."] } }), {
          status: 200,
        }),
      ),
    );
    await expect(
      createSteadfastOrder({ invoice: "A1", name: "x", phone: "01712345678", address: "Dhaka", codPaisa: 0 }),
    ).rejects.toThrow("already been taken");
  });

  it("maps statuses and checks the webhook token (including surrounding whitespace)", () => {
    expect(orderStatusForSteadfast("delivered")).toBe("delivered");
    expect(orderStatusForSteadfast("cancelled")).toBe("returned");
    expect(orderStatusForSteadfast("in_review")).toBeNull();
    expect(verifySteadfastWebhook("Bearer x")).toBe(false);
    vi.stubEnv("STEADFAST_WEBHOOK_TOKEN", "  secret-token\n");
    expect(verifySteadfastWebhook("Bearer secret-token")).toBe(true);
    expect(verifySteadfastWebhook("Bearer wrong-token!")).toBe(false);
  });

  it("surfaces attempts_left on 401 and normalizes trailing slashes on STEADFAST_BASE_URL", async () => {
    vi.stubEnv("STEADFAST_BASE_URL", "https://portal.packzy.com/api/v1///");
    vi.stubEnv("STEADFAST_API_KEY", "k");
    vi.stubEnv("STEADFAST_SECRET_KEY", "s");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ status: 401, message: "Unauthorized Access (invalid API credentials)", attempts_left: 7 }),
          { status: 401 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const err = await steadfastBalance().catch((e) => e);
    expect(fetchMock.mock.calls[0][0]).toBe("https://portal.packzy.com/api/v1/get_balance");
    expect(err).toBeInstanceOf(SteadfastError);
    expect(err.attemptsLeft).toBe(7);
    expect(err.message).toContain("Attempts left: 7.");
    expect(err.message).toContain("(HTTP 401)");
  });

  it("reports safe key diagnostics and SHA-256 fingerprints without leaking secret values", () => {
    vi.stubEnv("STEADFAST_API_KEY", ' "Api-Key: abcdef\u200B" ');
    vi.stubEnv("STEADFAST_SECRET_KEY", "secret-value\\n");
    vi.stubEnv("STEADFAST_WEBHOOK_TOKEN", "   ");
    const d = steadfastDiagnostics();
    expect(d.apiKeySet).toBe(true);
    expect(d.secretKeySet).toBe(true);
    expect(d.webhookTokenSet).toBe(false);
    expect(d.keysIdentical).toBe(false);
    expect(d.apiKeyRawDiffersFromTrimmed).toBe(true);
    expect(d.apiKeyRawLength).toBe(d.apiKeyLength + 2);
    expect(d.apiKeyFingerprint).toBe(credentialFingerprint('"Api-Key: abcdef\u200B"'));
    expect(d.secretKeyFingerprint).toBe(credentialFingerprint("secret-value\\n"));
    expect(d.apiKeyFingerprint).toMatch(/^[0-9A-F]{12}$/);
    expect(d.apiKeyIssues).toEqual(
      expect.arrayContaining(["leading_or_trailing_whitespace", "wrapped_in_quotes", "non_ascii_or_invisible"]),
    );
    expect(d.secretKeyIssues).toContain("escaped_newline");
    const serialized = JSON.stringify(d);
    expect(serialized).not.toContain("abcdef");
    expect(serialized).not.toContain("secret-value");

    vi.stubEnv("STEADFAST_API_KEY", "Api-Key: same");
    vi.stubEnv("STEADFAST_SECRET_KEY", "Api-Key: same");
    const same = steadfastDiagnostics();
    expect(same.keysIdentical).toBe(true);
    expect(same.apiKeyFingerprint).toBe(same.secretKeyFingerprint);
    expect(same.apiKeyIssues).toContain("starts_with_label");
  });

  it("matches swapped keys by fingerprint comparison", () => {
    const a = credentialFingerprint("real-api-key");
    const s = credentialFingerprint("real-secret-key");
    expect(a).not.toBe(s);
    vi.stubEnv("STEADFAST_API_KEY", "real-secret-key");
    vi.stubEnv("STEADFAST_SECRET_KEY", "real-api-key");
    const d = steadfastDiagnostics();
    expect(d.apiKeyFingerprint).toBe(s);
    expect(d.secretKeyFingerprint).toBe(a);
  });

  it("parses valid and invalid webhook payloads safely", () => {
    expect(parseSteadfastWebhookPayload(null)).toMatchObject({ ok: false });
    expect(parseSteadfastWebhookPayload({ status: "delivered" })).toMatchObject({ ok: false });
    expect(parseSteadfastWebhookPayload({ consignment_id: 123, status: "bad<script>" })).toMatchObject({ ok: false });
    expect(parseSteadfastWebhookPayload({ consignment_id: 123, tracking_message: "Rider assigned" })).toEqual({
      ok: true,
      consignmentId: "123",
      status: null,
      description: "Rider assigned",
      occurredAt: null,
    });
    expect(
      parseSteadfastWebhookPayload({
        consignment_id: "999",
        delivery_status: "Delivered",
        tracking_message: "Handed to customer",
        updated_at: "2026-12-19T06:00:00Z",
      }),
    ).toEqual({
      ok: true,
      consignmentId: "999",
      status: "delivered",
      description: "Handed to customer",
      occurredAt: "2026-12-19T06:00:00.000Z",
    });
  });

  it("protects shipments against out-of-order and regressive status updates", () => {
    expect(shouldApplyShipmentStatus("failed", "in_review")).toBe(false);
    expect(shouldApplyShipmentStatus("delivered", "pending")).toBe(false);
    expect(shouldApplyShipmentStatus("cancelled", "in_transit")).toBe(false);
    expect(shouldApplyShipmentStatus("in_review", "unknown")).toBe(false);
    expect(shouldApplyShipmentStatus("delivered", "cancelled")).toBe(false);
    expect(shouldApplyShipmentStatus("partial_delivered", "returned")).toBe(true);
    expect(shouldApplyShipmentStatus("in_review", "delivered")).toBe(true);
    // Strict forward progression still wins even if a manual poll updated last_synced_at afterwards.
    expect(shouldApplyShipmentStatus("in_review", "in_transit", "2026-12-19T10:00:00Z", "2026-12-19T09:50:00Z")).toBe(
      true,
    );
    // Backwards transition with older or missing timestamp is ignored.
    expect(shouldApplyShipmentStatus("in_transit", "pending", "2026-12-19T10:00:00Z", "2026-12-19T09:50:00Z")).toBe(
      false,
    );
    expect(shouldApplyShipmentStatus("in_transit", "pending")).toBe(false);
    // Explicitly newer timestamp on a non-terminal status change (e.g. courier puts shipment on hold) is allowed.
    expect(shouldApplyShipmentStatus("in_transit", "hold", "2026-12-19T10:00:00Z", "2026-12-19T10:05:00Z")).toBe(true);
  });
});

describe("Pathao", () => {
  it("builds a payload and clamps weight and quantity", () => {
    const p = buildPathaoPayload(
      {
        invoice: "SM-1",
        name: "করিম",
        phone: "01812345678",
        address: "House 3, Road 4, Mirpur, Dhaka",
        codPaisa: 50000,
        quantity: 0,
        weightKg: 0.1,
      },
      123,
    );
    expect(p).toMatchObject({
      store_id: 123,
      amount_to_collect: 500,
      item_quantity: 1,
      item_weight: 0.5,
      delivery_type: 48,
      item_type: 2,
    });
  });

  it("maps events and checks the signature", () => {
    expect(orderStatusForPathao("order.delivered")).toBe("delivered");
    expect(orderStatusForPathao("Partial Delivery")).toBe("delivered");
    expect(orderStatusForPathao("order.returned")).toBe("returned");
    expect(orderStatusForPathao("order.picked")).toBeNull();
    vi.stubEnv("PATHAO_WEBHOOK_SECRET", "abc");
    expect(verifyPathaoWebhook("abc")).toBe(true);
    expect(verifyPathaoWebhook("abd")).toBe(false);
  });
});

describe("courier event key", () => {
  it("is the same for a retried delivery, whatever the key order", () => {
    const a = courierEventKey("delivered", { consignment_id: 1, status: "delivered", meta: { x: 1, y: [1, 2] } });
    const b = courierEventKey("delivered", { meta: { y: [1, 2], x: 1 }, status: "delivered", consignment_id: 1 });
    expect(a).toBe(b);
  });
  it("differs for another status or another payload", () => {
    const base = courierEventKey("in_review", { consignment_id: 1 });
    expect(courierEventKey("delivered", { consignment_id: 1 })).not.toBe(base);
    expect(courierEventKey("in_review", { consignment_id: 1, updated_at: "later" })).not.toBe(base);
  });
});
