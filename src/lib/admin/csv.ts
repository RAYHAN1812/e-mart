/** Small CSV helpers for admin import and export. Handles quotes, commas and newlines in fields. */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

/** Escapes a value; a leading = + - @ is prefixed so spreadsheets don't run it as a formula. */
function escapeCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** Rows as text, for a file that is sent in parts. */
export const csvLines = (rows: unknown[][]) => rows.map((r) => r.map(escapeCell).join(",") + "\r\n").join("");

/** The mark in front tells Excel that the text is UTF-8, so Bangla shows correctly. */
export const toCsv = (header: string[], rows: unknown[][]) => "\ufeff" + csvLines([header, ...rows]);

/** A CSV as a download that no browser or proxy keeps a copy of. */
export const csvFile = (name: string, body: BodyInit) =>
  new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
      "Cache-Control": "no-store",
    },
  });

export type PriceStockRow = { line: number; sku: string; price?: number; compareAt?: number | null; stock?: number };

/** Reads rows of sku, price, compare_at_price, stock (taka). Blank cells leave a value unchanged; compare_at_price 0 clears it. */
export function parsePriceStock(text: string): { rows: PriceStockRow[]; errors: string[] } {
  const all = parseCsv(text);
  const errors: string[] = [];
  if (!all.length) return { rows: [], errors: ["The file is empty."] };
  const header = all[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const iSku = col("sku");
  if (iSku < 0) return { rows: [], errors: ["The first line must have an sku column."] };
  const iPrice = col("price");
  const iCompare = col("compare_at_price");
  const iStock = col("stock");
  const num = (s: string | undefined) =>
    s == null || s.trim() === "" ? undefined : Number(s.trim().replaceAll(",", ""));
  const rows: PriceStockRow[] = [];
  all.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const sku = (r[iSku] ?? "").trim();
    if (!sku) return errors.push(`Line ${line}: missing SKU`);
    const price = iPrice >= 0 ? num(r[iPrice]) : undefined;
    const compare = iCompare >= 0 ? num(r[iCompare]) : undefined;
    const stock = iStock >= 0 ? num(r[iStock]) : undefined;
    if (price !== undefined && !(Number.isFinite(price) && price >= 0))
      return errors.push(`Line ${line}: invalid price`);
    if (compare !== undefined && !(Number.isFinite(compare) && compare >= 0))
      return errors.push(`Line ${line}: invalid compare-at price`);
    if (stock !== undefined && !(Number.isInteger(stock) && stock >= 0))
      return errors.push(`Line ${line}: invalid stock`);
    rows.push({
      line,
      sku,
      price: price === undefined ? undefined : Math.round(price * 100),
      compareAt: compare === undefined ? undefined : compare === 0 ? null : Math.round(compare * 100),
      stock,
    });
  });
  return { rows, errors };
}
