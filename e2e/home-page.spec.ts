import { expect, test, type Browser, type Page } from "@playwright/test";
import { ensureStaff, picture, query, staffSignIn } from "./staff";

/** The home page and banner editor, from the draft to what visitors see. One shared record, so the tests take turns. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });

const MARKETING = "hp-marketing@pasara.local";
const PRODUCTS = "hp-products@pasara.local";
const SUPPORT = "hp-support@pasara.local";

test.beforeAll(async () => {
  await ensureStaff({ [MARKETING]: "marketing_manager", [PRODUCTS]: "product_manager", [SUPPORT]: "support_agent" });
  await query("delete from public.homepage_draft");
});

const region = (page: Page, name: string) => page.getByRole("region", { name });
const status = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });
async function open(page: Page) {
  await page.goto("/admin/content");
  await expect(page.getByRole("heading", { name: "Home page and banners" })).toBeVisible();
}
async function saveDraft(page: Page) {
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(status(page, "Draft saved.")).toBeVisible();
}
async function pressPublish(page: Page) {
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Publish" }).click();
}
async function publish(page: Page) {
  await pressPublish(page);
  await expect(status(page, "Published. Visitors see it now.")).toBeVisible();
}
/** A visitor without an account, on a computer or a phone. */
async function visitor(browser: Browser, path = "/", width = 1366) {
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await context.newPage();
  await page.goto(path);
  return page;
}
const stored = async (path: string) =>
  (await query("select 1 from storage.objects where bucket_id = 'site-media' and name = $1", [path])).length === 1;

test("a slide with words and a phone picture: draft, preview, publish, refresh", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await staffSignIn(page, MARKETING);
  await open(page);
  const hero = region(page, "Homepage slider");
  await hero.getByRole("button", { name: "Add a slide" }).click();
  await hero
    .getByLabel("Computer picture file")
    .last()
    .setInputFiles(await picture(page, "navy", 1400, 600));
  await expect(hero.getByRole("img", { name: "Computer picture preview" }).last()).toBeVisible();
  await hero
    .getByLabel("Phone picture file")
    .last()
    .setInputFiles(await picture(page, "maroon", 700, 700));
  await expect(hero.getByRole("img", { name: "Phone picture preview" }).last()).toBeVisible();
  await hero.getByLabel("Headline", { exact: true }).last().fill("E2E winter sale");
  await hero.getByLabel("Subtitle", { exact: true }).last().fill("Warm things for cold days");
  await hero.getByLabel("Headline, subtitle and button on the picture").last().selectOption("left");
  await hero.getByLabel("Button text").last().fill("See the offers");
  await hero.getByLabel("Link", { exact: true }).last().fill("/offers");
  const count = await hero.getByRole("listitem").count();
  for (let n = 1; n < count; n++) await hero.getByRole("button", { name: "Move E2E winter sale up" }).click();
  await saveDraft(page);

  // A visitor gets nothing of the draft, staff find it again after a refresh.
  let guest = await visitor(browser);
  await expect(guest.getByText("E2E winter sale")).toHaveCount(0);
  await guest.context().close();
  await page.reload();
  await expect(page.getByText("Draft, not published")).toBeVisible();
  await expect(hero.getByRole("listitem").first()).toContainText("E2E winter sale");

  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const inside = page.frameLocator("iframe");
  await expect(inside.getByText("Warm things for cold days")).toBeVisible();
  await inside.getByRole("link", { name: "E2E winter sale: See the offers" }).click();
  await expect(inside.getByText("Warm things for cold days")).toBeVisible();
  await page.getByRole("button", { name: "Computer" }).click();
  await expect(page.getByTitle("Home page on a computer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("iframe")).toHaveCount(0);

  await publish(page);
  const [row] = await query("select * from public.banners where title = 'E2E winter sale'");
  expect(row).toMatchObject({ text_position: "left", link_url: "/offers", position: 1 });
  for (const [width, file] of [
    [1366, row.image_path],
    [390, row.mobile_image_path],
  ] as const) {
    guest = await visitor(browser, "/", width);
    const slide = guest.getByRole("group", { name: /^1 of/ });
    await expect(slide.getByText("Warm things for cold days")).toBeVisible();
    const shown = () => slide.locator("img").evaluate((i: HTMLImageElement) => decodeURIComponent(i.currentSrc));
    await expect.poll(shown).toContain(file);
    expect(await guest.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await slide.getByRole("link", { name: "E2E winter sale: See the offers" }).click();
    await guest.waitForURL("**/offers");
    await guest.context().close();
  }
  await page.reload();
  await expect(page.getByText("Online", { exact: true })).toBeVisible();
  await expect(hero.getByRole("listitem").first()).toContainText("E2E winter sale");
});

test("sections: add a picture and the brands, hide, move and remove", async ({ page, browser }) => {
  test.setTimeout(60_000);
  await staffSignIn(page, MARKETING);
  await open(page);
  const list = page.getByRole("list", { name: "Sections of the home page" });
  const add = async (label: string) => {
    await page.getByLabel("Add a section").selectOption({ label });
    await page.getByRole("button", { name: "Add section" }).click();
  };
  await add("Picture with a link");
  await list.getByLabel("Headline", { exact: true }).last().fill("E2E wide picture");
  await list
    .getByLabel("Computer picture file")
    .last()
    .setInputFiles(await picture(page, "teal", 1200, 300));
  await expect(list.getByRole("img", { name: "Computer picture preview" }).last()).toBeVisible();
  await list.getByLabel("Headline, subtitle and button on the picture").last().selectOption("center");
  await list.getByLabel("Link", { exact: true }).last().fill("/products");
  await add("Brands");
  await list.getByLabel("Title", { exact: true }).last().fill("E2E brands");
  await list.getByRole("button", { name: "Move Brands: E2E brands up" }).click();
  await list.getByRole("checkbox", { name: /^Show Newsletter/ }).uncheck();
  await publish(page);

  let guest = await visitor(browser);
  await expect(guest.getByRole("link", { name: "E2E wide picture" })).toHaveAttribute("href", "/products");
  await expect(guest.getByRole("heading", { name: "E2E brands" })).toBeVisible();
  await expect(guest.locator('a[href^="/products?brand="]').first()).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Hear about offers first" })).toHaveCount(0);
  await guest.context().close();

  await list.getByRole("button", { name: "Delete Brands: E2E brands" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await list.getByRole("button", { name: "Delete Brands: E2E brands" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await list.getByRole("checkbox", { name: /^Show Newsletter/ }).check();
  // An emptied title is not replaced by the standard one, also after a refresh.
  const newsletter = list
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox", { name: /^Show Newsletter/ }) });
  const title = newsletter.getByLabel("Title", { exact: true });
  await newsletter.getByRole("button", { name: /^Edit / }).click();
  await expect(title).toHaveValue("Hear about offers first");
  await title.fill("");
  await publish(page);
  await page.reload();
  await newsletter.getByRole("button", { name: /^Edit / }).click();
  await expect(title).toHaveValue("");
  guest = await visitor(browser);
  await expect(guest.getByRole("heading", { name: "Hear about offers first" })).toHaveCount(0);
  await expect(guest.locator("main h2:empty, main p:empty")).toHaveCount(0);
  await guest.context().close();
  await title.fill("Hear about offers first");
  await publish(page);
  guest = await visitor(browser);
  await expect(guest.getByRole("heading", { name: "Hear about offers first" })).toBeVisible();
  await expect(guest.getByRole("heading", { name: "E2E brands" })).toHaveCount(0);
  await expect(guest.getByRole("link", { name: "E2E wide picture" })).toBeVisible();
  await guest.context().close();
});

test("the first products load at once only while no banner stands above them", async ({ page, browser }) => {
  await staffSignIn(page, MARKETING);
  await open(page);
  const list = page.getByRole("list", { name: "Sections of the home page" });
  // The sample shop gives the banner and the products the same place, so either can come first.
  const up = list.getByRole("button", { name: "Move Hero slider up" });
  while (await up.isEnabled()) await up.click();
  const banner = list.getByRole("checkbox", { name: "Show Hero slider" });
  const pictures = async () => {
    const guest = await visitor(browser);
    const found = await guest
      .locator("#all-products article img")
      .evaluateAll((all) =>
        all.slice(0, 6).map((i) => [i.getAttribute("loading"), i.getAttribute("fetchpriority")].join()),
      );
    await guest.context().close();
    return found;
  };
  const late = "lazy,auto";
  await banner.uncheck();
  await publish(page);
  expect(await pictures()).toEqual(["eager,high", "eager,auto", "eager,auto", "eager,auto", late, late]);
  await banner.check();
  await publish(page);
  expect(await pictures()).toEqual([late, late, late, late, late, late]);
});

test("announcements, a category banner and the popup reach the right pages", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const [category] = await query(
    "select id, slug, name from public.categories where is_active and parent_id is null order by position, name limit 1",
  );
  const [other] = await query(
    "select slug from public.categories where is_active and parent_id is null and id <> $1 order by position, name limit 1",
    [category.id],
  );
  await staffSignIn(page, MARKETING);
  await open(page);
  const bar = region(page, "Announcement bar");
  await bar.getByRole("button", { name: "Add an announcement" }).click();
  await bar.getByLabel("Announcement", { exact: true }).last().fill("E2E second line");
  await bar.getByLabel("Link", { exact: true }).last().fill("/flash-sale");
  const above = region(page, "Category pages");
  await above.getByRole("button", { name: "Add a category banner" }).click();
  await above.getByLabel("Computer picture file").setInputFiles(await picture(page, "olive", 1200, 300));
  await expect(above.getByRole("img", { name: "Computer picture preview" })).toBeVisible();
  await above.getByLabel("Headline", { exact: true }).fill("E2E category banner");
  await above.getByRole("combobox", { name: "Category" }).selectOption(category.id);
  const popup = region(page, "Popup");
  await popup.getByRole("button", { name: "Add a popup" }).click();
  await popup.getByLabel("Picture file", { exact: true }).setInputFiles(await picture(page, "purple", 500, 500));
  await expect(popup.getByRole("img", { name: "Picture preview", exact: true })).toBeVisible();
  await popup.getByLabel("Headline", { exact: true }).fill("E2E popup");
  await popup.getByLabel("Link", { exact: true }).fill("/offers");
  await publish(page);

  let guest = await visitor(browser, `/c/${category.slug}`);
  await expect(guest.getByRole("img", { name: "E2E category banner" })).toBeVisible();
  await expect(guest.getByLabel("Announcement").getByRole("link", { name: "E2E second line" })).toHaveCount(1);
  const dialog = guest.getByRole("dialog", { name: "E2E popup" });
  await expect(dialog).toBeVisible({ timeout: 12_000 });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  // Not again on the same day, and not on other categories' pages.
  await guest.goto(`/c/${other.slug}`);
  await expect(guest.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(guest.getByRole("img", { name: "E2E category banner" })).toHaveCount(0);
  await guest.waitForTimeout(5000);
  await expect(dialog).toHaveCount(0);
  await guest.context().close();
  // Never over the cart, also for someone who has not seen it. Then on a phone, inside the screen.
  guest = await visitor(browser, "/cart", 390);
  await guest.waitForTimeout(5000);
  await expect(guest.getByRole("dialog")).toHaveCount(0);
  await guest.goto("/");
  await expect(guest.getByRole("dialog", { name: "E2E popup" })).toBeVisible({ timeout: 12_000 });
  const box = (await guest.getByRole("dialog", { name: "E2E popup" }).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await guest.context().close();

  await popup.getByRole("button", { name: "Delete E2E popup" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await publish(page);
});

test("unfinished work, a lost connection, a double press and a colleague's change", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await staffSignIn(page, MARKETING);
  await open(page);
  const hero = region(page, "Homepage slider");
  const online = async () => (await query("select title from public.banners order by title")).map((r) => r.title);
  const before = await online();
  await hero.getByRole("button", { name: "Add a slide" }).click();
  await hero.getByLabel("Headline", { exact: true }).last().fill("E2E unfinished");
  await pressPublish(page);
  await expect(hero.getByRole("alert")).toHaveText("“E2E unfinished”: add a picture.");
  await hero
    .getByLabel("Computer picture file")
    .last()
    .setInputFiles({
      name: "page.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("<script>alert(1)</script>"),
    });
  await expect(hero.getByRole("alert").filter({ hasText: "Use a JPG, PNG, WebP or AVIF image." })).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await hero
    .getByLabel("Computer picture file")
    .last()
    .setInputFiles(await picture(page, "gray", 900, 400));
  await expect(hero.getByRole("img", { name: "Computer picture preview" }).last()).toBeVisible();
  await hero.getByLabel("Link", { exact: true }).last().fill("javascript:alert(1)");
  await pressPublish(page);
  await expect(hero.getByRole("alert")).toHaveText("“E2E unfinished”: Links start with / or https://.");
  await hero.getByLabel("Link", { exact: true }).last().fill("");
  expect(await online()).toEqual(before);

  const send = async (route: import("@playwright/test").Route) =>
    route.request().method() === "POST" ? route.abort() : route.continue();
  await page.route("**/admin/content*", send);
  await pressPublish(page);
  await expect(page.getByRole("alert").filter({ hasText: "No answer from the shop." })).toBeVisible();
  await expect(status(page, "Published.")).toHaveCount(0);
  await expect(hero.getByLabel("Headline", { exact: true }).last()).toHaveValue("E2E unfinished");
  await page.unroute("**/admin/content*", send);
  expect(await online()).toEqual(before);

  const posts: string[] = [];
  page.on("request", (r) => r.method() === "POST" && r.url().includes("/admin/content") && posts.push(r.url()));
  await page.getByRole("button", { name: "Save draft" }).dblclick();
  await expect(status(page, "Draft saved.")).toBeVisible();
  expect(posts).toHaveLength(1);

  // A colleague saves the same draft from another window. The older window can't overwrite it.
  const second = await (await browser.newContext({ storageState: await page.context().storageState() })).newPage();
  await open(second);
  await region(second, "Homepage slider").getByRole("button", { name: "Edit E2E unfinished" }).click();
  await region(second, "Homepage slider").getByLabel("Subtitle", { exact: true }).last().fill("From the other window");
  await saveDraft(second);
  await second.context().close();
  await hero.getByLabel("Subtitle", { exact: true }).last().fill("From the old window");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Someone else changed the home page" })).toBeVisible();
  const [draft] = await query("select data::text from public.homepage_draft");
  expect(draft.data).toContain("From the other window");

  // Discarding deletes the draft and the picture only it used.
  const file = /banners\/[0-9a-f]{40}\.png/;
  page.once("dialog", (d) => d.accept());
  await page.reload();
  const src = await hero.getByRole("listitem").last().locator("img").first().getAttribute("src");
  const path = file.exec(src!)![0];
  expect(await stored(path)).toBe(true);
  await page.getByRole("button", { name: "Discard draft" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard draft" }).click();
  await expect(status(page, "Draft discarded.")).toBeVisible();
  await expect(hero.getByText("E2E unfinished")).toHaveCount(0);
  expect(await stored(path)).toBe(false);
  expect(await online()).toEqual(before);
});

test("an earlier version can be opened and put back online", async ({ page }) => {
  await staffSignIn(page, MARKETING);
  await open(page);
  await page.getByText("Earlier versions").click();
  await page.getByRole("button", { name: "Open in the editor" }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Open" }).click();
  await expect(status(page, "This version is open in the editor.")).toBeVisible();
  await publish(page);
  expect(await query("select 1 from public.banners where title like 'E2E%'")).toHaveLength(0);
  expect(await query("select 1 from public.homepage_sections where kind = 'banner'")).toHaveLength(0);
});

test("only content staff get the editor and the preview", async ({ page }) => {
  for (const who of [PRODUCTS, SUPPORT]) {
    await page.context().clearCookies();
    await staffSignIn(page, who);
    for (const path of ["/admin/content", "/admin/home-preview"]) {
      await page.goto(path);
      await expect(page.getByRole("button", { name: "Publish" })).toHaveCount(0);
      await expect(page.locator("#all-products")).toHaveCount(0);
      await expect(page.getByText(/don.t have (access|permission)|not allowed/i).first()).toBeVisible();
    }
  }
  await page.context().clearCookies();
  await page.goto("/admin/home-preview");
  await page.waitForURL(/\/admin\/login/);
});

test("a category picture and a brand logo: add, show, replace, delete", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const key = Date.now().toString(36);
  await staffSignIn(page, PRODUCTS);
  await page.goto("/admin/categories");
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add a category" }) });
  await add.getByLabel("Name", { exact: true }).fill(`E2E ${key}`);
  await add.getByLabel("Picture file", { exact: true }).setInputFiles(await picture(page, "red", 410, 410));
  await expect(add.getByRole("img", { name: "Picture preview" })).toBeVisible();
  // A wrong link name keeps what was typed and the picture.
  await add.getByLabel("Link name").fill("sample-audio");
  const [taken] = await query("select slug from public.categories where slug = 'sample-audio'");
  if (taken) {
    await add.getByRole("button", { name: "Add a category" }).click();
    await expect(add.getByRole("alert")).toHaveText("Another category already has this link name.");
    await expect(add.getByLabel("Name", { exact: true })).toHaveValue(`E2E ${key}`);
    await expect(add.getByRole("img", { name: "Picture preview" })).toBeVisible();
  }
  await add.getByLabel("Link name").fill(`e2e-${key}`);
  await add.getByRole("button", { name: "Add a category" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Category added." })).toBeVisible();
  const read = async () =>
    (await query("select image_path from public.categories where slug = $1", [`e2e-${key}`]))[0]?.image_path as string;
  const first = await read();
  expect(first).toMatch(/^categories\/[0-9a-f]{40}\.png$/);
  const guest = await visitor(browser, "/categories");
  await expect(guest.getByRole("link", { name: new RegExp(`E2E ${key}`) }).first()).toBeVisible();
  await guest.context().close();

  const row = page.getByRole("listitem").filter({ hasText: `/e2e-${key}` });
  await row.getByRole("button", { name: "Edit", exact: true }).first().click();
  await row.getByLabel("Picture file", { exact: true }).setInputFiles(await picture(page, "blue", 410, 410));
  await expect(row.getByRole("button", { name: "Undo" })).toBeVisible();
  await row.getByRole("button", { name: "Save category" }).click();
  await expect(row.getByRole("status").filter({ hasText: "Category saved." })).toBeVisible();
  const next = await read();
  expect(next).not.toBe(first);
  expect([await stored(first), await stored(next)]).toEqual([false, true]);
  await page.getByRole("button", { name: `Delete E2E ${key}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("status").filter({ hasText: `“E2E ${key}” deleted.` })).toBeVisible();
  await expect(row).toHaveCount(0);
  expect(await stored(next)).toBe(false);

  await page.goto("/admin/brands");
  const brand = page.locator("form").filter({ has: page.getByRole("button", { name: "Add brand" }) });
  await brand.getByLabel("Name", { exact: true }).fill(`E2E brand ${key}`);
  await brand.getByLabel("Logo file").setInputFiles(await picture(page, "green", 420, 200));
  await expect(brand.getByRole("img", { name: "Logo preview" })).toBeVisible();
  await brand.getByRole("button", { name: "Add brand" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Brand added." })).toBeVisible();
  const [made] = await query("select slug, logo_path from public.brands where name = $1", [`E2E brand ${key}`]);
  expect(made.slug).toBe(`e2e-brand-${key}`);
  expect(await stored(made.logo_path)).toBe(true);
  await page.getByRole("button", { name: `Delete E2E brand ${key}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("status").filter({ hasText: "deleted." })).toBeVisible();
  expect(await stored(made.logo_path)).toBe(false);
});

test("customer stories: added, changed, hidden and deleted, up to the home page", async ({ page, browser }) => {
  test.setTimeout(60_000);
  await query("delete from public.testimonials where customer_name = 'E2E Person'");
  /** What a new visitor gets; opened again for a few seconds, so only a page that stays old fails. */
  const expectSeen = (text: string, shown: boolean) =>
    expect
      .poll(
        async () => {
          const guest = await visitor(browser);
          const n = await guest.getByText(text).count();
          await guest.context().close();
          return n > 0;
        },
        { timeout: 10_000 },
      )
      .toBe(shown);
  await staffSignIn(page, MARKETING);
  await open(page);
  const stories = page.locator("section").filter({ hasText: "Add a customer story" });
  const add = stories.locator("form").filter({ has: page.getByRole("button", { name: "Add story" }) });
  await add.getByLabel("Customer name").fill("E2E Person");
  await add.getByLabel("What they said").fill("E2E story, first words");
  await add.getByRole("button", { name: "Add story" }).dblclick();
  await expect(add.getByRole("status")).toHaveText("Customer story added.");
  await expect(add.getByLabel("Customer name")).toHaveValue("");
  const row = stories.locator("li").filter({ hasText: "E2E Person" });
  await expect(row).toHaveCount(1);
  await expectSeen("E2E story, first words", true);

  await row.getByText("Edit", { exact: true }).click();
  await row.getByLabel("What they said").fill("E2E story, other words");
  await row.getByRole("button", { name: "Save story" }).click();
  await expect(row.getByRole("status")).toHaveText("Customer story saved.");
  await expectSeen("E2E story, other words", true);
  await row.getByLabel("Show").uncheck();
  await row.getByRole("button", { name: "Save story" }).click();
  await expect(row.getByText("Hidden", { exact: true })).toBeVisible();
  await expectSeen("E2E story, other words", false);

  await row.getByRole("button", { name: "Delete the story of E2E Person" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: "Delete the story of E2E Person" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
  expect(await query("select 1 from public.testimonials where customer_name = 'E2E Person'")).toHaveLength(0);
});

test("information pages: a saved text is what visitors read, and an empty one brings the template back", async ({
  page,
  browser,
}) => {
  await staffSignIn(page, MARKETING);
  await page.goto("/admin/content/pages/about");
  const text = page.getByLabel(/^Content/);
  const save = async () => {
    await page.getByRole("button", { name: "Save page" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Page saved." })).toBeVisible();
  };
  const before = await text.inputValue();
  await text.fill("## E2E heading\n\nE2E words about the shop.");
  await save();
  const guest = await visitor(browser, "/about");
  await expect(guest.getByRole("heading", { name: "E2E heading" })).toBeVisible();
  await expect(guest.getByText("E2E words about the shop.")).toBeVisible();
  await page.reload();
  await expect(text).toHaveValue("## E2E heading\n\nE2E words about the shop.");
  // Without the tick the page stays, with the starting template in place of the text.
  await page.getByLabel("Published").uncheck();
  await save();
  expect((await guest.goto("/about"))!.status()).toBe(200);
  await expect(guest.getByText("E2E words about the shop.")).toHaveCount(0);
  await page.getByLabel("Published").check();
  await save();
  await guest.reload();
  await expect(guest.getByText("E2E words about the shop.")).toBeVisible();
  await text.fill(before);
  await save();
  await guest.reload();
  await expect(guest.getByText("E2E words about the shop.")).toHaveCount(0);
  await guest.context().close();
});
