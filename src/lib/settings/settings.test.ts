import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { key: string; value: unknown; updated_at: string; is_public?: boolean };
const state = vi.hoisted(() => ({ rows: [] as unknown[], onWrite: null as null | (() => void) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: () => ({
      select: () => ({
        in: async (_: string, keys: string[]) => ({
          data: (state.rows as Row[]).filter((r) => keys.includes(r.key)).map((r) => ({ ...r })),
          error: null,
        }),
      }),
      update: ({ value }: { value: unknown }) => {
        const where: Record<string, string> = {};
        const q = {
          eq: (k: string, v: string) => ((where[k] = v), q),
          select: async () => {
            state.onWrite?.();
            const row = (state.rows as Row[]).find((r) => r.key === where.key && r.updated_at === where.updated_at);
            if (row) Object.assign(row, { value, updated_at: "later" });
            return { data: row ? [{ key: row.key }] : [], error: null };
          },
        };
        return q;
      },
      insert: async (row: Row) => {
        if ((state.rows as Row[]).some((r) => r.key === row.key)) return { error: { code: "23505" } };
        state.rows.push({ ...row, updated_at: "new" });
        return { error: null };
      },
    }),
  }),
}));

import { siteImage } from "./image-url";
import { parseVersions, versionsOf } from "./versions";
import { saveSettings, STALE_TEXT } from "./write";
import { parseStoreStatus, pauseMessage } from "../store-status/status";

const rows = () => state.rows as Row[];

describe("saveSettings", () => {
  beforeEach(() => {
    state.onWrite = null;
    state.rows = [{ key: "brand", value: { name: "A", tagline: "T" }, updated_at: "1" }];
  });

  it("changes only what the form edits", async () => {
    const error = await saveSettings(versionsOf(rows(), "brand"), {
      brand: { value: (now: unknown) => ({ ...(now as object), name: "B" }) },
    });
    expect(error).toBeNull();
    expect(rows()[0].value).toEqual({ name: "B", tagline: "T" });
  });

  it("writes nothing when someone else saved first", async () => {
    const opened = versionsOf(rows(), "brand");
    rows()[0].updated_at = "2";
    expect(await saveSettings(opened, { brand: { value: "mine" } })).toBe(STALE_TEXT);
    expect(rows()[0].value).toEqual({ name: "A", tagline: "T" });
  });

  it("notices a save that lands between its own check and write", async () => {
    state.onWrite = () => (rows()[0].updated_at = "2");
    expect(await saveSettings(versionsOf(rows(), "brand"), { brand: { value: "mine" } })).toBe(STALE_TEXT);
    expect(rows()[0].value).toEqual({ name: "A", tagline: "T" });
  });

  it("adds a missing row once, and refuses when the versions are missing for a saved row", async () => {
    expect(await saveSettings(versionsOf(rows(), "x"), { x: { value: 1, isPublic: true } })).toBeNull();
    expect(rows()[1]).toMatchObject({ key: "x", value: 1, is_public: true });
    expect(await saveSettings(versionsOf([], "x"), { x: { value: 2 } })).toBe(STALE_TEXT);
    expect(await saveSettings("not json", { brand: { value: 2 } })).toBe(STALE_TEXT);
  });
});

it("reads versions safely", () => {
  expect(parseVersions(null)).toEqual({});
  expect(parseVersions('["a"]')).toEqual({});
  expect(parseVersions('{"a":"1","b":2}')).toEqual({ a: "1" });
});

it("accepts only the shop's own pictures", () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example.co");
  const own = "https://db.example.co/storage/v1/object/public/site-media/banners/a.webp";
  expect(siteImage("")).toEqual({ ok: true, url: null });
  expect(siteImage("/brand/sadid-mart-mark.png")).toEqual({ ok: true, url: "/brand/sadid-mart-mark.png" });
  expect(siteImage(own)).toEqual({ ok: true, url: own });
  for (const bad of [
    "https://evil.example/a.png",
    "//evil.example/a.png",
    "javascript:alert(1)",
    "/../secret.png",
    own.replace("site-media", "invoices"),
    own.replace("a.webp", "../x/a.webp"),
    own.replace("a.webp", "a.svg"),
  ])
    expect(siteImage(bad)).toEqual({ ok: false });
  vi.unstubAllEnvs();
});

it("keeps the shop open when the pause setting is missing or damaged", () => {
  expect(parseStoreStatus(null).ordersPaused).toBe(false);
  expect(parseStoreStatus({ ordersPaused: "yes" }).ordersPaused).toBe(false);
  expect(pauseMessage({ ordersPaused: true, message: "" })).toMatch(/অর্ডার/);
  expect(pauseMessage({ ordersPaused: true, message: "Eid" })).toBe("Eid");
});
