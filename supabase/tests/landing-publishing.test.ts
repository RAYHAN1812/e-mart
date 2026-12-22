import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, connect, createUser, ids } from "./helpers";

let c: Client;
let marketer: string;
let support: string;
let pageId: string;
const PRODUCT = "00000000-0000-4000-c000-000000000002";

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  marketer = await createUser(c, "marketing@test.local", "marketing_manager");
  support = await createUser(c, "support@test.local", "support_agent");
}, 60_000);
afterAll(async () => c?.end());

beforeEach(async () => {
  await c.query("delete from public.landing_pages");
  const { rows } = await c.query(
    `insert into public.landing_pages (product_id, slug, title, headline, is_published, config)
     values ($1, 'offer', 'Live title', 'Live headline', true, '{}') returning id`,
    [PRODUCT],
  );
  pageId = rows[0].id;
});

const staff = <T>(userId: string, fn: () => Promise<T>, commit = true) =>
  as(c, { role: "authenticated", userId }, fn, commit);
const content = (over: Record<string, unknown> = {}) => ({
  product_id: PRODUCT,
  slug: "offer",
  title: "Draft title",
  headline: "Draft headline",
  cta_label: "Order",
  faqs: [{ q: "Q", a: "A" }],
  benefits: [],
  show_reviews: true,
  config: { footer: { show: false } },
  ...over,
});
const saveDraft = (data = content()) =>
  staff(marketer, async () => {
    const { rows } = await c.query(
      `insert into public.landing_page_drafts (landing_page_id, data, updated_by) values ($1, $2, $3)
       on conflict (landing_page_id) do update set data = excluded.data, updated_by = excluded.updated_by
       returning updated_at::text as at`,
      [pageId, JSON.stringify(data), marketer],
    );
    return rows[0].at as string;
  });
const publish = (userId: string, expected: string | null, version: number | null = null) =>
  staff(userId, async () => {
    const { rows } = await c.query("select public.publish_landing_page($1, $2::timestamptz, $3) as r", [
      pageId,
      expected,
      version,
    ]);
    return rows[0].r as { version: number; slug: string; old_slug: string };
  });
const live = async () => (await c.query("select * from public.landing_pages where id = $1", [pageId])).rows[0];
const versions = async () =>
  (await c.query("select * from public.landing_page_versions where landing_page_id = $1 order by version", [pageId]))
    .rows;

describe("landing page drafts", () => {
  it("never change the live page and are invisible to visitors", async () => {
    await saveDraft();
    expect((await live()).title).toBe("Live title");
    await expect(as(c, { role: "anon" }, () => c.query("select * from public.landing_page_drafts"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(c, { role: "anon" }, () => c.query("select * from public.landing_page_versions"))).rejects.toThrow(
      /permission denied/,
    );
  });
  it("can't be read or written by staff without the marketing permission", async () => {
    await saveDraft();
    const seen = await staff(support, () => c.query("select * from public.landing_page_drafts"), false);
    expect(seen.rowCount).toBe(0);
    await expect(
      staff(support, () =>
        c.query("insert into public.landing_page_drafts (landing_page_id, data, updated_by) values ($1, '{}', $2)", [
          pageId,
          support,
        ]),
      ),
    ).rejects.toThrow();
  });
});

describe("publishing", () => {
  it("puts the whole draft online at once, keeps the first version and removes the draft", async () => {
    const at = await saveDraft();
    expect(await publish(marketer, at)).toEqual({ version: 2, slug: "offer", old_slug: "offer" });
    const row = await live();
    expect(row).toMatchObject({ title: "Draft title", headline: "Draft headline", cta_label: "Order" });
    expect(row.config).toEqual({ footer: { show: false } });
    expect(row.faqs).toEqual([{ q: "Q", a: "A" }]);
    const v = await versions();
    expect(v.map((x) => [x.version, x.action, x.data.title])).toEqual([
      [1, "first", "Live title"],
      [2, "published", "Draft title"],
    ]);
    expect(v[1].created_by).toBe(marketer);
    expect((await c.query("select 1 from public.landing_page_drafts")).rowCount).toBe(0);
  });
  it("refuses a draft that changed after it was opened, and changes nothing", async () => {
    const at = await saveDraft();
    await saveDraft(content({ title: "Someone else" }));
    await expect(publish(marketer, at)).rejects.toThrow(/stale_draft/);
    expect((await live()).title).toBe("Live title");
    expect(await versions()).toHaveLength(0);
  });
  it("leaves the live page alone when the draft can't be saved in full", async () => {
    const at = await saveDraft(content({ title: "x" }));
    await expect(publish(marketer, at)).rejects.toThrow(/check constraint/);
    expect((await live()).title).toBe("Live title");
    expect(await versions()).toHaveLength(0);
    expect((await c.query("select 1 from public.landing_page_drafts")).rowCount).toBe(1);
  });
  it("needs the marketing permission", async () => {
    const at = await saveDraft();
    await expect(publish(support, at)).rejects.toThrow(/not_allowed/);
    await expect(
      as(c, { role: "anon" }, () => c.query("select public.unpublish_landing_page($1)", [pageId])),
    ).rejects.toThrow(/permission denied/);
  });
  it("puts an older version back and keeps an unfinished draft", async () => {
    await publish(marketer, await saveDraft());
    const first = (await versions())[0];
    await saveDraft(content({ title: "Next idea" }));
    await publish(marketer, null, Number(first.id));
    expect((await live()).title).toBe("Live title");
    const v = await versions();
    expect(v[2]).toMatchObject({ version: 3, action: "restored", restored_from: 1 });
    expect((await c.query("select data ->> 'title' as t from public.landing_page_drafts")).rows[0].t).toBe("Next idea");
  });
  it("can't put another page's version online", async () => {
    await publish(marketer, await saveDraft());
    const other = (await versions())[0];
    const { rows } = await c.query(
      `insert into public.landing_pages (product_id, slug, title, headline) values ($1, 'two', 'Two', 'Two') returning id`,
      [PRODUCT],
    );
    pageId = rows[0].id;
    await expect(publish(marketer, null, Number(other.id))).rejects.toThrow(/not_found/);
  });
  it("takes a page offline, and staff can't edit the history", async () => {
    await staff(marketer, () => c.query("select public.unpublish_landing_page($1)", [pageId]));
    expect((await live()).is_published).toBe(false);
    expect((await versions()).map((x) => x.action)).toEqual(["unpublished"]);
    await expect(staff(marketer, () => c.query("delete from public.landing_page_versions"))).rejects.toThrow(
      /permission denied/,
    );
  });
  it("records a deleted page in the audit log", async () => {
    await staff(marketer, () => c.query("delete from public.landing_pages where id = $1", [pageId]));
    const { rows } = await c.query("select action, old_data from public.audit_logs where record_id = $1", [pageId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].old_data.title).toBe("Live title");
  });
});

describe("campaign window for landing prices", () => {
  const unit = async (campaign: unknown) => {
    await c.query("update public.landing_pages set config = $2 where id = $1", [
      pageId,
      JSON.stringify({ campaign, offers: { items: [{ variant_id: ids.kettle, price: 120000 }] } }),
    ]);
    return as(c, { role: "service_role" }, async () => {
      const { rows } = await c.query("select public.compute_quote($1::jsonb, 'Dhaka', 'dhanmondi', null) as q", [
        JSON.stringify([{ variant_id: ids.kettle, quantity: 1, landing: "offer" }]),
      ]);
      return rows[0].q.lines[0].unit_price as number;
    });
  };
  // Dhaka clock text, an hour either side of now.
  const at = (h: number) => new Date(Date.now() + (6 + h) * 3600_000).toISOString().slice(0, 16);

  it("charges the landing price only while the campaign runs", async () => {
    expect(await unit(undefined)).toBe(120000);
    expect(await unit({ starts_at: "", ends_at: "" })).toBe(120000);
    expect(await unit({ starts_at: at(-1), ends_at: at(1) })).toBe(120000);
    expect(await unit({ starts_at: at(1), ends_at: "" })).toBe(165000);
    expect(await unit({ starts_at: "", ends_at: at(-1) })).toBe(165000);
  });
  it("charges the store price, without an error, when a date is impossible", async () => {
    expect(await unit({ starts_at: "", ends_at: "2026-02-31T10:00" })).toBe(165000);
    expect(await unit({ starts_at: "soon", ends_at: "" })).toBe(165000);
  });
});
