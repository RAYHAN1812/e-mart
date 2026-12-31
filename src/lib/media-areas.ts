import type { Permission } from "@/lib/auth/permissions";

type Area = { bucket: "product-media" | "site-media"; folder: string; permission: Permission };

/** Where each kind of picture is kept and which right it takes to change it. The storage rules in the database agree. */
export const MEDIA_AREAS = {
  product: { bucket: "product-media", folder: "products", permission: "products.write" },
  category: { bucket: "site-media", folder: "categories", permission: "products.write" },
  brand: { bucket: "site-media", folder: "brands", permission: "products.write" },
  site: { bucket: "site-media", folder: "banners", permission: "content.write" },
  landing: { bucket: "site-media", folder: "landing-pages", permission: "marketing.write" },
} as const satisfies Record<string, Area>;
export type MediaArea = keyof typeof MEDIA_AREAS;

/** Product pictures that move are refused: the shop can't make those smaller. */
export const needsStill = (area: MediaArea) => area === "product";

export const isMediaArea = (value: unknown): value is MediaArea =>
  typeof value === "string" && Object.hasOwn(MEDIA_AREAS, value);

/** The name of a picture in the shop's own storage: not an address, and nothing that climbs out of its folder. */
export const isStoredPath = (path: string) =>
  path.length <= 300 && !path.includes("..") && /^[\w-]+(\/[\w.-]+)*\/[\w.-]+\.(jpe?g|png|webp|avif)$/i.test(path);
