/**
 * Categories kept out of the public homepage and the admin category list (owner's request, Dec 2026).
 * Nothing is deleted: the categories, their products and their /c/<slug> pages all stay as they are.
 * To show one again, remove its slug from this list and deploy.
 */
export const HIDDEN_CATEGORY_SLUGS: ReadonlySet<string> = new Set(["baby-bibs", "camphor-balls", "file-organizers"]);

export const isHiddenCategory = (slug: string | null | undefined) => !!slug && HIDDEN_CATEGORY_SLUGS.has(slug);
