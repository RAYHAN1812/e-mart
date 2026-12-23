import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, ids } from "./helpers";

let c: Client;
const staff: Record<string, string> = {};
const anon = { role: "anon" as const };
const by = (role: string) => ({ role: "authenticated" as const, userId: staff[role] });
const uuid = (n: number) => `00000000-0000-4000-e000-${String(n).padStart(12, "0")}`;

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  for (const role of ["marketing_manager", "product_manager", "order_manager", "support_agent"])
    staff[role] = await createUser(c, `home-${role}@example.com`, role);
  staff.customer = await createUser(c, "home-customer@example.com");
  await c.query("delete from public.banners; delete from public.homepage_sections");
  await c.query(
    `insert into public.banners (id, placement, title, image_path, position) values
       ($1, 'hero', 'Winter', 'banners/winter.webp', 0), ($2, 'hero', 'Old offer', 'banners/old.webp', 1)`,
    [uuid(1), uuid(2)],
  );
  await c.query(
    "insert into public.homepage_sections (id, kind, position) values ($1, 'hero', 1), ($2, 'featured', 2)",
    [uuid(11), uuid(12)],
  );
});
afterAll(async () => c?.end());

const banner = (n: number, over: object = {}) => ({
  id: uuid(n),
  placement: "hero",
  title: "Winter",
  image_path: "banners/winter.webp",
  is_active: true,
  ...over,
});
const sections = [
  { id: uuid(12), kind: "featured", title: "Picked for you", config: {}, is_active: true },
  { id: uuid(13), kind: "banner", title: "Eid", config: { image_path: "banners/eid.webp" }, is_active: false },
];
/** Stores the draft as this person and gives back its time stamp, as the site does. */
const draft = (role: string, data: object) =>
  as(
    c,
    by(role),
    async () => {
      const { rows } = await c.query(
        `insert into public.homepage_draft (data, updated_by) values ($1, $2)
         on conflict (id) do update set data = excluded.data, updated_by = excluded.updated_by returning updated_at::text`,
        [data, staff[role]],
      );
      return rows[0].updated_at as string;
    },
    true,
  );
const publish = (role: string, expected: string | null) =>
  as(c, by(role), async () => (await c.query("select public.publish_homepage($1)", [expected])).rows, true);
const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: { code: string; message: string }) => (e.code === "P0001" ? e.message : e.code),
  );
const titles = async () =>
  (await c.query("select title from public.banners where placement = 'hero' order by position")).rows.map(
    (r) => r.title,
  );

describe("home page draft", () => {
  it("stays invisible to visitors, customers and staff without the content right", async () => {
    await draft("marketing_manager", { banners: [banner(1, { title: "Secret sale" })], sections });
    for (const who of [anon, by("customer")])
      expect(await code(as(c, who, () => c.query("select * from public.homepage_draft")))).toMatch(/ok|42501/);
    expect(await code(as(c, anon, () => c.query("select * from public.homepage_draft")))).toBe("42501");
    for (const role of ["customer", "product_manager", "order_manager", "support_agent"]) {
      const { rowCount } = await as(c, by(role), () => c.query("select * from public.homepage_draft"));
      expect(rowCount, role).toBe(0);
      expect(await code(draft(role, { banners: [], sections: [] })), role).toBe("42501");
      expect(await code(publish(role, null)), role).toBe("42501");
    }
    expect(await titles()).toEqual(["Winter", "Old offer"]);
  });

  it("refuses a draft without its two lists, and a second draft", async () => {
    for (const data of [{}, { banners: [] }, { banners: {}, sections: [] }])
      expect(await code(draft("marketing_manager", data))).toBe("23514");
    expect(
      await code(c.query(`insert into public.homepage_draft (id, data) values (2, '{"banners":[],"sections":[]}')`)),
    ).toBe("23514");
  });

  it("can't be saved in someone else's name", async () => {
    const forged = as(c, by("marketing_manager"), () =>
      c.query("update public.homepage_draft set updated_by = $1", [staff.support_agent]),
    );
    expect(await code(forged)).toBe("42501");
  });
});

describe("publishing the home page", () => {
  it("refuses a draft that somebody changed since it was read", async () => {
    const mine = await draft("marketing_manager", { banners: [banner(1)], sections });
    await draft("marketing_manager", { banners: [banner(1, { title: "Newer" })], sections });
    expect(await code(publish("marketing_manager", mine))).toBe("stale_draft");
    expect(await titles()).toEqual(["Winter", "Old offer"]);
  });

  it("changes, adds, removes and orders everything in one step, and keeps the earlier state", async () => {
    const before = (await c.query("select updated_at from public.banners where id = $1", [uuid(1)])).rows[0].updated_at;
    const at = await draft("marketing_manager", {
      banners: [
        banner(3, {
          title: "Eid sale",
          subtitle: "Up to half price",
          alt: "A family opening parcels",
          mobile_image_path: "banners/eid-phone.webp",
          text_position: "left",
          cta_label: "See all",
          link_url: "/offers",
          starts_at: "2026-12-24T18:00:00.000Z",
        }),
        banner(1),
        banner(4, { placement: "category", category_id: ids.audioCategory }),
      ],
      sections,
    });
    await publish("marketing_manager", at);
    expect(await titles()).toEqual(["Eid sale", "Winter"]);
    const eid = (await c.query("select * from public.banners where id = $1", [uuid(3)])).rows[0];
    expect(eid).toMatchObject({
      subtitle: "Up to half price",
      text_position: "left",
      mobile_image_path: "banners/eid-phone.webp",
    });
    expect(eid.starts_at.toISOString()).toBe("2026-12-24T18:00:00.000Z");
    const now = await c.query(
      "select kind, title, position, is_active from public.homepage_sections order by position",
    );
    expect(now.rows).toEqual([
      { kind: "featured", title: "Picked for you", position: 1, is_active: true },
      { kind: "banner", title: "Eid", position: 2, is_active: false },
    ]);
    // Same content, new place: the row itself was kept.
    expect(
      (await c.query("select created_at < $2 as kept from public.banners where id = $1", [uuid(1), eid.created_at]))
        .rows[0].kept,
    ).toBe(true);
    expect(before).toBeTruthy();
    const { rows: history } = await c.query(
      "select action, created_by, data from public.homepage_versions order by id",
    );
    expect(history.map((h) => h.action)).toEqual(["first", "published"]);
    expect(history[0].data.banners.map((b: { title: string }) => b.title)).toEqual(["Winter", "Old offer"]);
    expect(history[1].created_by).toBe(staff.marketing_manager);
    expect((await c.query("select 1 from public.homepage_draft")).rowCount).toBe(0);
  });

  it("changes nothing at all when one row is wrong", async () => {
    const at = await draft("marketing_manager", {
      banners: [banner(5, { title: "Fine" }), banner(6, { placement: "nowhere" })],
      sections: [],
    });
    expect(await code(publish("marketing_manager", at))).toBe("23514");
    const late = await draft("marketing_manager", {
      banners: [banner(5, { starts_at: "2026-12-25T00:00:00Z", ends_at: "2026-12-24T00:00:00Z" })],
      sections: [],
    });
    expect(await code(publish("marketing_manager", late))).toBe("23514");
    expect(await titles()).toEqual(["Eid sale", "Winter"]);
    expect((await c.query("select 1 from public.homepage_sections")).rowCount).toBe(2);
  });

  it("does not write unchanged banners again, so the audit log stays readable", async () => {
    const list = (await c.query("select public.homepage_snapshot() as s")).rows[0].s;
    const log = async () =>
      (await c.query("select count(*)::int as n from public.audit_logs where table_name = 'banners'")).rows[0].n;
    const before = await log();
    await publish("marketing_manager", await draft("marketing_manager", list));
    expect(await log()).toBe(before);
  });

  it("keeps the last fifty versions", async () => {
    const list = (await c.query("select public.homepage_snapshot() as s")).rows[0].s;
    await c.query(
      "insert into public.homepage_versions (action, data) select 'published', $1 from generate_series(1, 60)",
      [{ banners: [], sections: [] }],
    );
    await publish("marketing_manager", await draft("marketing_manager", list));
    expect((await c.query("select count(*)::int as n from public.homepage_versions")).rows[0].n).toBe(50);
  });

  it("history can be read by content staff only, and changed by nobody", async () => {
    const read = (role: string) => as(c, by(role), () => c.query("select 1 from public.homepage_versions limit 1"));
    expect((await read("marketing_manager")).rowCount).toBe(1);
    expect((await read("product_manager")).rowCount).toBe(0);
    for (const sql of ["delete from public.homepage_versions", "update public.homepage_versions set data = '{}'"])
      expect(await code(as(c, by("marketing_manager"), () => c.query(sql)))).toBe("42501");
  });
});

describe("pictures of the home page", () => {
  it("count as used while a draft, a section or an earlier version shows them", async () => {
    await draft("marketing_manager", { banners: [banner(7, { image_path: "banners/only-draft.webp" })], sections: [] });
    const { rows } = await c.query("select public.media_in_use($1) as p", [
      ["banners/only-draft.webp", "banners/eid.webp", "banners/winter.webp", "banners/nobody.webp"],
    ]);
    expect(rows.map((r) => r.p).sort()).toEqual(["banners/eid.webp", "banners/only-draft.webp", "banners/winter.webp"]);
  });

  it("a deleted category takes its own banner with it", async () => {
    await c.query("insert into public.categories (id, name, slug) values ($1, 'Lamps', 'lamps')", [uuid(90)]);
    await c.query(
      "insert into public.banners (id, placement, title, image_path, category_id) values ($1, 'category', 'Lamps', 'banners/l.webp', $2)",
      [uuid(91), uuid(90)],
    );
    await c.query("delete from public.categories where id = $1", [uuid(90)]);
    expect((await c.query("select 1 from public.banners where id = $1", [uuid(91)])).rowCount).toBe(0);
  });
});
