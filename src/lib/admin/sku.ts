/** Letters with an optional dash, then the running number, then an optional pack number: FS118, MHM-123, THT-118-2. */
const pattern = /^([A-Z]+-?)(\d{1,9})(?:-\d+)?$/;
/** Start of the numbering in a shop without a product yet. */
export const FIRST_SKU = "SKU-101";

/**
 * The SKU for the next new product: the letters most of this shop's SKUs start with, and one more than their highest
 * number. Every shop keeps its own way of writing it. SKUs that follow another pattern don't count.
 */
export function nextSku(used: string[]): string {
  const series = new Map<string, { count: number; top: number }>();
  for (const sku of used) {
    const m = pattern.exec(sku.trim().toUpperCase());
    if (!m) continue;
    const s = series.get(m[1]!) ?? { count: 0, top: 0 };
    series.set(m[1]!, { count: s.count + 1, top: Math.max(s.top, Number(m[2])) });
  }
  const usual = [...series].sort((a, b) => b[1].count - a[1].count || b[1].top - a[1].top)[0];
  return usual ? `${usual[0]}${usual[1].top + 1}` : FIRST_SKU;
}

/** The SKU for one more package of a product: the first one's SKU, then -2, -3 and so on. */
export function packSku(first: string, taken: string[]): string {
  const used = new Set(taken.map((s) => s.toLowerCase()));
  for (let n = 2; ; n++) if (!used.has(`${first}-${n}`.toLowerCase())) return `${first}-${n}`;
}

/** The same package SKUs with another start, for when a colleague took the number a moment earlier. */
export const moveSkus = <T extends { sku: string }>(variants: T[], from: string, to: string): T[] =>
  variants.map((v) =>
    v.sku === from || v.sku.startsWith(`${from}-`) ? { ...v, sku: to + v.sku.slice(from.length) } : v,
  );
