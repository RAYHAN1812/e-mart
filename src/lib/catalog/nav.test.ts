import { describe, expect, it } from "vitest";
import type { Category } from "./types";
import { navButtons } from "./nav";

const cat = (slug: string, over: Partial<Category> = {}) =>
  ({ id: slug, slug, name: slug, parent_id: null, show_in_nav: false, ...over }) as unknown as Category;

const hidden = ["baby-bibs", "camphor-balls", "file-organizers"];

describe("top navigation categories", () => {
  it("never offers the three hidden categories, even when they are first or chosen in admin", () => {
    const all = [...hidden.map((s) => cat(s, { show_in_nav: true })), cat("kitchen"), cat("toys"), cat("decor")];
    expect(navButtons(all, { hideHidden: true }).map((c) => c.slug)).toEqual(["kitchen", "toys", "decor"]);
    const first = [...hidden.map((s) => cat(s)), cat("kitchen"), cat("toys"), cat("decor"), cat("tools")];
    expect(navButtons(first, { hideHidden: true }).map((c) => c.slug)).toEqual(["kitchen", "toys", "decor"]);
  });
  it("keeps every other category and the chosen order", () => {
    const all = [
      cat("a"),
      cat("b", { show_in_nav: true }),
      cat("c", { show_in_nav: true }),
      cat("child", { parent_id: "a" }),
    ];
    expect(navButtons(all, { hideHidden: true }).map((c) => c.slug)).toEqual(["b", "c"]);
  });
  it("leaves the full choice for the desktop bar when not asked to hide", () => {
    const first = [...hidden.map((s) => cat(s)), cat("kitchen")];
    expect(navButtons(first).map((c) => c.slug)).toEqual(hidden);
  });
});
