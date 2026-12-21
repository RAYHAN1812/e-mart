import { isHiddenCategory } from "@/config/hidden-categories";
import type { Category } from "./types";

/** Categories the owner keeps off the top navigation; their /c/ pages and products are untouched. */
export const withoutHidden = (categories: Category[]) => categories.filter((c) => !isHiddenCategory(c.slug));

/** Up to three category buttons: the ones chosen in admin Categories, else the first three top categories. */
export function navButtons(categories: Category[]): Category[] {
  const topLevel = withoutHidden(categories).filter((c) => !c.parent_id);
  const chosen = topLevel.filter((c) => c.show_in_nav);
  return (chosen.length ? chosen : topLevel).slice(0, 3);
}
