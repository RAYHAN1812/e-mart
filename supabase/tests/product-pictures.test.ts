import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, ids, orderPayload, placeOrder } from "./helpers";

let c: Client;
const staff: Record<string, string> = {};
const product = ids.headphonesProduct;

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  for (const role of ["product_manager", "marketing_manager", "administrator", "support_agent"])
    staff[role] = await createUser(c, `pictures-${role}@example.com`, role);
  staff.customer = await createUser(c, "pictures-customer@example.com");
});
afterAll(async () => c?.end());

const by = (role: string) => ({ role: "authenticated" as const, userId: staff[role] });
type Row = { id: string; storage_path: string; alt: string; caption: string | null; width: number | null };
const pictures = async () =>
  (await c.query<Row>("select * from product_images where product_id = $1 order by position", [product])).rows;
const paths = async () => (await pictures()).map((p) => p.storage_path);

/** Saves the product with this picture list, as the product manager would from the editor. */
const save = async (images: object[], over: object = {}) => {
  const { rows } = await c.query(
    `select to_jsonb(p) || jsonb_build_object('variants',
       (select jsonb_agg(to_jsonb(v)) from product_variants v where v.product_id = p.id and v.is_active)) as p
     from products p where id = $1`,
    [product],
  );
  await as(
    c,
    by("product_manager"),
    () => c.query("select admin_save_product($1)", [{ ...rows[0].p, images, ...over }]),
    true,
  );
};

describe("pictures of a product", () => {
  it("keeps each picture's own row when it is moved, replaced or edited", async () => {
    await save([
      { storage_path: "products/a.webp", alt: "Front", caption: "Front view", width: 800, height: 600 },
      { storage_path: "products/b.webp", alt: "Back" },
      { storage_path: "products/c.webp", alt: "" },
    ]);
    const [a, b, last] = await pictures();
    await save([
      { id: last.id, storage_path: "products/c.webp", alt: "Box" },
      { id: a.id, storage_path: "products/a-cropped.webp" },
      { id: b.id, storage_path: "products/b.webp", caption: "  " },
    ]);
    const now = await pictures();
    expect(now.map((p) => p.id)).toEqual([last.id, a.id, b.id]);
    expect(now[0].alt).toBe("Box");
    // The new file has another size, which nobody told: the old one must not stay.
    expect(now[1]).toMatchObject({ alt: "Front", caption: "Front view", width: null });
    expect(now[2].caption).toBeNull();
  });

  it("removes only what staff took away, not what a colleague added meanwhile", async () => {
    const [first, second, third] = await pictures();
    await c.query(
      "insert into product_images (product_id, storage_path, position) values ($1, 'products/new.webp', 9)",
      [product],
    );
    await save([{ ...third }, { ...first }], { removed_images: [second.id] });
    expect(await paths()).toEqual([third.storage_path, first.storage_path, "products/new.webp"]);
  });

  it("still does what the previous version of the site expects: the list is the whole truth", async () => {
    await save([{ storage_path: "products/new.webp", alt: "New" }]);
    expect(await pictures()).toMatchObject([{ storage_path: "products/new.webp", alt: "New" }]);
  });

  it("never touches a picture of another product", async () => {
    const other = (
      await c.query(
        "insert into product_images (product_id, storage_path) select id, 'products/other.webp' from products where id <> $1 limit 1 returning id",
        [product],
      )
    ).rows[0].id;
    await save([{ id: other, storage_path: "products/mine.webp", alt: "" }], { removed_images: [other] });
    const { rows } = await c.query("select storage_path from product_images where id = $1", [other]);
    expect(rows).toEqual([{ storage_path: "products/other.webp" }]);
    expect(await paths()).toContain("products/mine.webp");
  });

  it("refuses more than 20 pictures and keeps the old ones", async () => {
    const before = await paths();
    const many = Array.from({ length: 21 }, (_, i) => ({ storage_path: `products/${i}.webp`, alt: "" }));
    await expect(save(many)).rejects.toThrow(/up to 20/);
    expect(await paths()).toEqual(before);
  });

  it("leaves the pictures alone when only other fields are saved", async () => {
    const before = await pictures();
    await save([], { images: undefined, name: "Renamed headphones", status_line: " In stock ", package_select: true });
    expect(await pictures()).toEqual(before);
    const { rows } = await c.query("select name, status_line, package_select from products where id = $1", [product]);
    expect(rows[0]).toEqual({ name: "Renamed headphones", status_line: "In stock", package_select: true });
  });
});

describe("which files are still used", () => {
  const inUse = async (...list: string[]) =>
    (await as(c, { role: "service_role" }, () => c.query("select media_in_use($1) as p", [list]))).rows.map((r) => r.p);

  it("looks in every column that names a picture", async () => {
    const { rows } = await c.query(
      `select table_name || '.' || column_name as place from information_schema.columns
       join information_schema.tables using (table_schema, table_name)
       where table_schema = 'public' and table_type = 'BASE TABLE'
         and column_name ~ '(image|images|logo|photo|picture|icon|storage|media)_(path|paths|url)$'`,
    );
    const source = (await c.query("select prosrc from pg_proc where proname = 'media_refs'")).rows[0].prosrc as string;
    const missing = rows
      .map((r) => r.place as string)
      .filter((place) => {
        const [table, column] = place.split(".");
        return !source.split("union").some((part) => part.includes(column) && part.includes(`public.${table}`));
      });
    expect(missing).toEqual([]);
  });

  it("finds a picture in past orders, landing page versions and settings", async () => {
    await save([{ storage_path: "products/ordered.webp", alt: "" }]);
    const order = await placeOrder(c, orderPayload({ items: [{ variant_id: ids.headphones, quantity: 1 }] }));
    expect(order).toBeTruthy();
    await save([{ storage_path: "products/later.webp", alt: "" }]);
    await c.query(
      `insert into landing_pages (product_id, slug, title, headline, config)
       values ($1, 'pictures-test', 'Title', 'Headline', '{"banners":[{"image_path":"landing-pages/hero.webp"}]}')`,
      [product],
    );
    await c.query(
      "insert into settings (key, value) values ('test.logo', '\"https://x.co/storage/v1/object/public/site-media/banners/logo.png\"')",
    );
    expect(
      await inUse("products/ordered.webp", "landing-pages/hero.webp", "banners/logo.png", "products/gone.webp", ""),
    ).toEqual(["products/ordered.webp", "landing-pages/hero.webp", "banners/logo.png"]);
  });

  it("lists files nothing uses, but not new ones, and only to the server", async () => {
    await c.query(
      `insert into storage.objects (bucket_id, name, metadata, created_at) values
        ('product-media', 'products/later.webp', '{"size": 10}', now() - interval '3 days'),
        ('product-media', 'products/left-over.webp', '{"size": 20}', now() - interval '3 days'),
        ('product-media', 'products/just-uploaded.webp', '{"size": 30}', now())`,
    );
    const { rows } = await as(c, { role: "service_role" }, () => c.query("select * from unused_media()"));
    expect(rows).toMatchObject([{ bucket: "product-media", path: "products/left-over.webp", bytes: "20" }]);
    for (const call of [
      "unused_media()",
      "media_in_use('{a}')",
      "media_refs()",
      `save_product_pictures('${product}', '[]')`,
    ])
      await expect(as(c, by("administrator"), () => c.query(`select * from ${call}`))).rejects.toThrow(
        /permission denied/,
      );
  });
});

describe("storage rules", () => {
  /** What a role may do with one file: add it, see it, remove it. */
  const rights = async (role: string, bucket: string, name: string) => {
    const actor = role === "anon" ? { role: "anon" as const } : by(role);
    await c.query("delete from storage.objects where name = $1", [name]);
    const add = await as(c, actor, () =>
      c.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]),
    ).then(
      () => true,
      () => false,
    );
    await c.query("insert into storage.objects (bucket_id, name) values ($1, $2) on conflict do nothing", [
      bucket,
      name,
    ]);
    const count = (sql: string) =>
      as(c, actor, async () => (await c.query(sql, [bucket, name])).rowCount === 1).catch(() => false);
    const see = await count("select 1 from storage.objects where bucket_id = $1 and name = $2");
    const remove = await count("delete from storage.objects where bucket_id = $1 and name = $2");
    return [add && "add", see && "see", remove && "remove"].filter(Boolean).join(" ") || "nothing";
  };
  const all = "add see remove";

  it.each([
    ["product-media", "products/x.webp", { administrator: all, product_manager: all }],
    ["site-media", "banners/x.webp", { administrator: all, marketing_manager: all }],
    ["site-media", "categories/x.webp", { administrator: all, marketing_manager: all, product_manager: all }],
    ["site-media", "brands/x.webp", { administrator: all, marketing_manager: all, product_manager: all }],
    ["site-media", "landing-pages/x.webp", { administrator: all, marketing_manager: all, product_manager: all }],
  ])("%s %s", async (bucket, name, allowed: Record<string, string>) => {
    for (const role of ["administrator", "product_manager", "marketing_manager", "support_agent", "customer", "anon"])
      expect([role, await rights(role, bucket, name)]).toEqual([role, allowed[role] ?? "nothing"]);
  });

  it("the picture folders take pictures only, up to 5 MB", async () => {
    const { rows } = await c.query("select * from storage.buckets where id in ('product-media', 'site-media')");
    expect(rows).toHaveLength(2);
    for (const b of rows) {
      expect(b.allowed_mime_types.sort()).toEqual(["image/avif", "image/jpeg", "image/png", "image/webp"]);
      expect(Number(b.file_size_limit)).toBe(5 * 1024 * 1024);
    }
  });
});
