import { isHiddenCategory } from "@/config/hidden-categories";
import type { Category } from "./types";

/** Up to three category buttons: the ones chosen in admin Categories, else the first three top categories. */
export function navButtons(categories: Category[], opts: { hideHidden?: boolean } = {}): Category[] {
  const pool = opts.hideHidden ? categories.filter((c) => !isHiddenCategory(c.slug)) : categories;
  const topLevel = pool.filter((c) => !c.parent_id);
  const chosen = topLevel.filter((c) => c.show_in_nav);
  return (chosen.length ? chosen : topLevel).slice(0, 3);
}
