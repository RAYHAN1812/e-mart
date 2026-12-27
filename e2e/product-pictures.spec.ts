import { expect, test, type Locator, type Page } from "@playwright/test";
import { movingPictures } from "../src/lib/test-pictures";
import { ensureStaff, picture, query, staffSignIn } from "./staff";

/** The pictures of a product, from the chosen file to the customer's page, the database and the storage. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");

const ROLES = {
  owner: "super_admin",
  products: "product_manager",
  orders: "order_manager",
  support: "support_agent",
  marketing: "marketing_manager",
};
const account = (role: string, project: string) => `pp-${project}-${role}@pasara.local`;

type Row = {
  id: string;
  storage_path: string;
  alt: string;
  caption: string | null;
  description: string | null;
  width: number;
  height: number;
};
const rows = async (slug: string): Promise<Row[]> =>
  query(
    `select i.id, i.storage_path, i.alt, i.caption, i.description, i.width, i.height
     from public.product_images i join public.products p on p.id = i.product_id where p.slug = $1 order by i.position`,
    [slug],
  );
const stored = async (path: string) =>
  (await query("select 1 from storage.objects where bucket_id = 'product-media' and name = $1", [path])).length === 1;

const cards = (page: Page) => page.getByRole("list", { name: "Pictures" }).getByRole("listitem");
const save = (page: Page) => page.getByRole("button", { name: "Save changes" });
async function saved(page: Page) {
  await save(page).click();
  await expect(page.getByText("Saved successfully.")).toBeVisible();
}
/** The colour of one spot of a stored picture, as red, green, blue. `x` and `y` run from 0 to 1. */
async function colourAt(page: Page, path: string, x: number, y: number) {
  return page.evaluate(
    async ([url, x, y]) => {
      const img = await createImageBitmap(await (await fetch(url as string)).blob());
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [img.width, img.height];
      const pen = canvas.getContext("2d")!;
      pen.drawImage(img, 0, 0);
      const dot = pen.getImageData(Math.floor(img.width * +x), Math.floor(img.height * +y), 1, 1).data;
      return [...dot.subarray(0, 3)].map((v) => Math.round(v / 64) * 64);
    },
    [`/admin/media?area=product&path=${encodeURIComponent(path)}`, x, y] as const,
  );
}
/** Drags with a finger on phones and with the mouse elsewhere. */
async function drag(page: Page, from: Locator, to: Locator, finger: boolean) {
  await from.scrollIntoViewIfNeeded();
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  const start = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  const end = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const steps = [0.3, 0.6, 1].map((t) => ({ x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t }));
  if (!finger) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const at of steps) await page.mouse.move(at.x, at.y);
    return page.mouse.up();
  }
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
  for (const at of steps) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test.beforeAll(async ({}, info) => {
  await ensureStaff(
    Object.fromEntries(Object.entries(ROLES).map(([key, role]) => [account(key, info.project.name), role])),
  );
});
/** A product of its own for each test, removed again afterwards. Its files are left to the clean-up. */
let slug = "";
test.beforeEach(({}, info) => {
  slug = `e2e-pictures-${info.project.name}-${info.testId.slice(-6)}-${Date.now().toString(36)}`;
});
test.afterEach(async () => {
  await query("delete from public.products where slug = $1", [slug]);
});

/** Makes a product with these pictures on the page for new products and ends on its own page. */
async function createProduct(page: Page, files: Awaited<ReturnType<typeof picture>>[]) {
  await page.goto("/admin/products/new");
  await page.getByLabel("Add pictures").setInputFiles(files);
  await expect(cards(page).getByRole("img")).toHaveCount(files.length);
  await page.getByLabel(/^Product name\s*Bengali/).fill(`Pictures ${slug}`);
  await page.getByLabel("Web address (slug)").fill(slug);
  await page.getByLabel("Category *").selectOption({ index: 1 });
  await page.getByLabel(/^Price \(৳\)/).fill("500");
  await page.getByLabel(/^SKU/).fill(slug.toUpperCase());
  await page.getByLabel("Status", { exact: true }).selectOption("active");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByText("The product was created.")).toBeVisible();
}
/** Pages that were left stay in the document, hidden. A refresh leaves only the one that is shown. */
async function refresh(page: Page) {
  await page.reload();
  await expect(page.getByText("The product was created.")).toBeHidden();
}

test("add, order, edit, replace, describe and delete pictures, up to the customer's page", async ({
  page,
  isMobile,
  browser,
}, info) => {
  test.setTimeout(90_000);
  await staffSignIn(page, account("products", info.project.name));
  const shade = info.project.name === "mobile" ? 700 : 701; // Each project has files of its own.
  await createProduct(page, [
    await picture(page, "red", 900, shade),
    await picture(page, "green", 900, shade),
    await picture(page, "blue", 900, shade),
  ]);
  await refresh(page);
  const first = await rows(slug);
  expect(first.map((r) => [r.width, r.height])).toEqual(Array(3).fill([900, shade]));
  for (const r of first) {
    expect(r.storage_path).toMatch(/^products\/[0-9a-f]{40}\.png$/);
    expect(await stored(r.storage_path)).toBe(true);
  }
  const [red, green, blue] = first;

  // Order: the last one to the front by dragging, then green becomes the main picture with its button.
  await drag(page, page.getByLabel("Drag picture 3 to another place"), cards(page).nth(0), isMobile);
  await expect(page.getByText("Picture 3 is now number 1.")).toBeVisible();
  await cards(page).nth(2).getByRole("button", { name: "Make main" }).click();
  await page.getByRole("button", { name: "Move picture 2 later" }).click();
  await saved(page);
  expect((await rows(slug)).map((r) => r.id)).toEqual([green.id, red.id, blue.id]);

  // Edit: turn the main picture to the right and keep a square. The black corner moves from the top left to the top right.
  await cards(page).nth(0).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Turn right" }).click();
  await expect(page.getByText(`Result: ${shade} × 900`)).toBeVisible();
  await page.getByRole("button", { name: "3:4" }).click();
  await page.getByLabel("Width in pixels").fill("300");
  await expect(page.getByText("Result: 300 × 400")).toBeVisible();
  await page.getByRole("button", { name: "Use this picture" }).click();
  await expect(page.getByText("Picture changed. Save the product")).toBeVisible();

  // Replace the second one, describe it, and delete the third after a second thought.
  await page.getByLabel("Replace picture 2").setInputFiles(await picture(page, "orange", 500, shade));
  await expect(cards(page).nth(1)).toContainText(`500 × ${shade}`);
  await cards(page).nth(1).getByText("Texts").click();
  await page.getByLabel("Alt text for picture 2").fill("An orange box");
  await page.getByLabel("Caption for picture 2").fill("Packed for you");
  await page.getByLabel("Description for picture 2").fill("Every box is checked by hand.");
  await page.getByRole("button", { name: "Delete picture 3" }).click();
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(cards(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Delete picture 3" }).click();
  await page.getByRole("alertdialog", { name: "Delete picture 3" }).getByRole("button", { name: "Delete" }).click();
  await expect(cards(page)).toHaveCount(2);
  // Nothing of this counts before it is saved.
  expect((await rows(slug)).map((r) => r.storage_path)).toEqual([green, red, blue].map((r) => r.storage_path));
  await saved(page);

  const last = await rows(slug);
  expect(last.map((r) => r.id)).toEqual([green.id, red.id]);
  expect(last[0]).toMatchObject({ width: 300, height: 400 });
  expect(last[1]).toMatchObject({
    width: 500,
    height: shade,
    alt: "An orange box",
    caption: "Packed for you",
    description: "Every box is checked by hand.",
  });
  expect(await colourAt(page, last[0].storage_path, 0.02, 0.9)).toEqual([0, 128, 0]);
  expect(await colourAt(page, last[1].storage_path, 0.5, 0.5)).toEqual([256, 192, 0]);
  // The files that were replaced or deleted are gone, the new ones are there.
  for (const r of first) expect(await stored(r.storage_path), r.storage_path).toBe(false);
  for (const r of last) expect(await stored(r.storage_path), r.storage_path).toBe(true);

  // The same after a refresh.
  await page.reload();
  await expect(cards(page)).toHaveCount(2);
  await expect(cards(page).nth(1).getByRole("img", { name: "An orange box" })).toBeVisible();
  await expect(cards(page).nth(1)).toContainText("Texts (3 of 3 filled in)");

  // A customer sees them in this order, with their words.
  const guest = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  await guest.goto(`/product/${slug}`);
  const main = guest.getByRole("button", { name: "Show image 1" });
  await expect(main).toHaveAttribute("aria-current", "true");
  await expect(guest.getByRole("button", { name: /^Show image/ })).toHaveCount(2);
  await guest.getByRole("button", { name: "Show image 2" }).click();
  const big = guest.getByRole("img", { name: "An orange box" });
  await expect(big).toBeVisible();
  await expect.poll(() => big.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(guest.getByText("Packed for you").first()).toBeVisible();
  await expect(guest.getByText("Every box is checked by hand.").first()).toBeVisible();
  expect(await guest.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await guest.context().close();
});

test("saving a price leaves the pictures alone, also those a colleague added meanwhile", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Same code on every screen size");
  await staffSignIn(page, account("products", info.project.name));
  await createProduct(page, [await picture(page, "red", 310, 200), await picture(page, "blue", 310, 200)]);
  // Without a refresh, the way staff work: the form for the next new product is empty, not filled with this one.
  const shown = (l: Locator) => l.filter({ visible: true });
  await shown(page.getByRole("link", { name: "Products", exact: true }))
    .first()
    .click();
  await shown(page.getByRole("link", { name: "New product" })).click();
  await page.waitForURL("**/admin/products/new");
  await expect(shown(page.getByLabel(/^Product name\s*Bengali/))).toHaveValue("");
  await expect(shown(page.getByText("Main", { exact: true }))).toHaveCount(0);
  const [{ id }] = await query("select id from public.products where slug = $1", [slug]);
  await page.goto(`/admin/products/${id}`);
  const before = await rows(slug);
  const other = "products/0000000000000000000000000000000000000001.png";
  await query(
    `insert into public.product_images (product_id, storage_path, position) select id, $2, 9 from public.products where slug = $1`,
    [slug, other],
  );
  await page.getByLabel(/^Price \(৳\)/).fill("650");
  await saved(page);
  expect((await rows(slug)).map((r) => r.storage_path)).toEqual([...before.map((r) => r.storage_path), other]);
  // Now the list on screen has three; deleting one of the first two keeps the colleague's.
  await expect(cards(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Delete picture 1" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await saved(page);
  expect((await rows(slug)).map((r) => r.storage_path)).toEqual([before[1].storage_path, other]);
  const [price] = await query(
    "select v.price from public.product_variants v join public.products p on p.id = v.product_id where p.slug = $1",
    [slug],
  );
  expect(Number(price.price)).toBe(65000);
});

test("wrong files, a lost connection and a double press end with a clear answer", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Same code on every screen size");
  test.setTimeout(60_000);
  await staffSignIn(page, account("products", info.project.name));
  await createProduct(page, [await picture(page, "red", 320, 200)]);
  await refresh(page);
  const add = page.getByLabel("Add pictures");
  const alert = (text: string) => cards(page).getByRole("alert").filter({ hasText: text });
  const good = await picture(page, "purple", 320, 200);
  const file = (name: string, mimeType: string, content: string | Buffer) => ({
    name,
    mimeType,
    buffer: Buffer.from(content),
  });

  // Several at once: the good one arrives, each bad one says what is wrong with it.
  await add.setInputFiles([
    file("page.jpg", "image/jpeg", "<script>alert(1)</script>"),
    file("tool.exe", "application/x-msdownload", "MZ this is a program"),
    file("drawing.svg", "image/svg+xml", "<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>"),
    file("half.png", "image/png", good.buffer.subarray(0, good.buffer.length - 20)),
    file("huge.png", "image/png", Buffer.concat([good.buffer.subarray(0, 60), Buffer.alloc(5 * 1024 * 1024, 7)])),
    good,
  ]);
  await expect(cards(page).getByRole("img")).toHaveCount(2, { timeout: 20_000 });
  await expect(alert("Use a JPG, PNG, WebP or AVIF image.")).toHaveCount(3);
  await expect(alert("half.png")).toHaveCount(1);
  await expect(alert("huge.png")).toHaveCount(1);
  while (await page.getByRole("button", { name: "Dismiss" }).count())
    await page.getByRole("button", { name: "Dismiss" }).first().click();

  // A picture that moves is refused in clear words, by the page and by the server itself.
  const moves = "Animated pictures (moving WebP or GIF) can't be used for products";
  await add.setInputFiles([
    { name: "moving.webp", mimeType: "image/webp", buffer: Buffer.from(movingPictures.webp) },
    { name: "moving.gif", mimeType: "image/gif", buffer: Buffer.from(movingPictures.gif) },
  ]);
  await expect(alert(moves)).toHaveCount(2);
  await expect(cards(page).getByRole("img")).toHaveCount(2);
  while (await page.getByRole("button", { name: "Dismiss" }).count())
    await page.getByRole("button", { name: "Dismiss" }).first().click();
  const answer = await page.evaluate(
    async (bytes) => {
      const form = new FormData();
      form.set("area", "product");
      form.set("file", new File([new Uint8Array(bytes)], "photo.webp", { type: "image/webp" }));
      const r = await fetch("/admin/media", { method: "POST", body: form });
      return { status: r.status, error: (await r.json()).error as string };
    },
    [...movingPictures.webp],
  );
  expect(answer.status).toBe(400);
  expect(answer.error).toContain(moves);

  // No connection while a picture is sent: it can be sent again.
  await page.route("**/admin/media", (r) => r.abort());
  await add.setInputFiles(await picture(page, "cyan", 320, 200));
  await expect(alert("The picture couldn't be sent. Check your connection and try again.")).toBeVisible();
  await page.unroute("**/admin/media");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(cards(page).getByRole("img")).toHaveCount(3);
  // The same picture twice stays one picture.
  await add.setInputFiles(good);
  await expect(page.getByRole("alert").filter({ hasText: "is already in the list" })).toBeVisible();
  await expect(cards(page)).toHaveCount(3);

  // No connection while saving: nothing typed is lost and nothing claims to be saved.
  const posts: string[] = [];
  page.on("request", (r) => r.method() === "POST" && r.url().includes("/admin/products/") && posts.push(r.url()));
  const address = new URL(page.url()).pathname;
  await page.route(`**${address}*`, (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await page.getByLabel("Warranty").fill("Six months");
  await save(page).click();
  await expect(page.getByText("No answer from the shop. Check your connection, then try again.")).toBeVisible();
  await expect(page.getByText("Saved successfully.")).toBeHidden();
  await expect(page.getByLabel("Warranty")).toHaveValue("Six months");
  expect(await rows(slug)).toHaveLength(1);

  // Back online, two presses in a row save once.
  await page.unroute(`**${address}*`);
  posts.length = 0;
  await save(page).dblclick();
  await expect(page.getByText("Saved successfully.")).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(await rows(slug)).toHaveLength(3);
});

test("only staff who manage products can add or read files for them", async ({ page, playwright }, info) => {
  test.skip(info.project.name !== "desktop", "Same code on every screen size");
  const photo = await picture(page, "teal", 330, 200);
  const base = info.project.use.baseURL!;
  const send = (area: string, headers: Record<string, string> = { origin: base }) =>
    page.request.post("/admin/media", { headers, multipart: { area, file: photo }, maxRedirects: 0 });

  const nobody = await playwright.request.newContext({ baseURL: base });
  const out = await nobody.post("/admin/media", {
    headers: { origin: base },
    multipart: { area: "product", file: photo },
    maxRedirects: 0,
  });
  expect(out.status()).not.toBe(200);
  await nobody.dispose();

  const may: Record<string, string[]> = {
    products: ["product", "category", "brand"],
    marketing: ["site", "landing"],
    orders: [],
    support: [],
  };
  for (const [role, areas] of Object.entries(may)) {
    await page.context().clearCookies();
    await staffSignIn(page, account(role, info.project.name));
    for (const area of ["product", "category", "brand", "site", "landing"])
      expect((await send(area)).status(), `${role} → ${area}`).toBe(areas.includes(area) ? 200 : 403);
    expect((await send("nonsense")).status()).toBe(400);
    // The page itself has no editor for them either.
    if (role === "orders") {
      await page.goto("/admin/products/new");
      await expect(page.getByLabel("Add pictures")).toHaveCount(0);
    }
  }

  await page.context().clearCookies();
  await staffSignIn(page, account("products", info.project.name));
  expect((await send("product", { origin: "https://example.com" })).status()).toBe(403);
  expect((await send("product", {})).status()).toBe(403);
  for (const path of ["../site-media/banners/x.png", "products/../../secret.png", "/etc/passwd", "products/x.html"])
    expect((await page.request.get(`/admin/media?area=product&path=${encodeURIComponent(path)}`)).status(), path).toBe(
      400,
    );
});

test("unused pictures can be looked at and deleted, used ones stay", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Same code on every screen size");
  await staffSignIn(page, account("owner", info.project.name));
  await createProduct(page, [await picture(page, "red", 340, 200)]);
  const [used] = await rows(slug);
  const sent = await page.request.post("/admin/media", {
    headers: { origin: info.project.use.baseURL! },
    multipart: { area: "product", file: await picture(page, "lime", 340, 200) },
  });
  const { path } = await sent.json();
  await query("update storage.objects set created_at = now() - interval '3 days' where name = any($1)", [
    [path, used.storage_path],
  ]);

  await page.goto("/admin/settings?tab=performance");
  await page.getByText("Look at them first").click();
  await expect(page.locator(`img[src$="${path}"]`)).toBeVisible();
  await expect(page.locator(`img[src$="${used.storage_path}"]`)).toHaveCount(0);
  const press = page.getByRole("button", { name: /^Delete (it|these)/ });
  page.once("dialog", (d) => d.dismiss());
  await press.click();
  expect(await stored(path)).toBe(true);
  page.once("dialog", (d) => d.accept());
  await press.click();
  await expect.poll(() => stored(path)).toBe(false);
  expect(await stored(used.storage_path)).toBe(true);
  const [note] = await query(
    `select l.old_data ->> 'name' as name from public.audit_logs l join auth.users u on u.id = l.actor_id
     where l.table_name = 'unused_pictures' and u.email = $1 order by l.id desc limit 1`,
    [account("owner", info.project.name)],
  );
  expect(note.name).toMatch(/^\d+ pictures?$/);
});

test("a product made from the landing page editor gets its pictures too", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Same code on every screen size");
  await staffSignIn(page, account("owner", info.project.name));
  await page.goto("/admin/landing-pages/new");
  await page.getByText("Create a new product for this page").click();
  const name = `Pictures ${slug}`;
  await page.getByLabel("Product name *").fill(name);
  await page.getByLabel("Category *").selectOption({ index: 1 });
  await page
    .getByLabel("Add pictures")
    .setInputFiles([await picture(page, "red", 350, 200), await picture(page, "navy", 350, 200)]);
  await expect(cards(page).getByRole("img")).toHaveCount(2);
  await cards(page).nth(1).getByRole("button", { name: "Make main" }).click();
  await page.getByLabel("Price (৳) *", { exact: true }).fill("450");
  await page.getByRole("button", { name: "Create product and use it here" }).click();
  await expect(page.getByLabel("Add pictures")).toHaveCount(0);
  const [made] = await query("select id, slug from public.products where name = $1", [name]);
  slug = made.slug;
  const saved = await rows(slug);
  expect(saved.map((r) => [r.width, r.height])).toEqual([
    [350, 200],
    [350, 200],
  ]);
  expect(await colourAt(page, saved[0].storage_path, 0.5, 0.5)).toEqual([0, 0, 128]);
});
