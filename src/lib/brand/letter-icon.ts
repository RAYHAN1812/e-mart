import type { Brand } from "@/config/brand";

/** A browser tab icon for a store that has not uploaded one, as a data address, so it costs no extra request. */
export function letterIcon(brand: Pick<Brand, "name" | "colors">): string {
  const letter = (brand.name.trim()[0] ?? "").toUpperCase().replace(/[<>&"']/g, "");
  const { primary, primaryForeground } = brand.colors;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${primary}"/>` +
    `<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="38" fill="${primaryForeground}">${letter}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
