/**
 * Number and date formatting for the shop. The site is in English, so numbers use Latin digits.
 * (The helpers keep their old names so every caller stays the same.)
 */

const numberFormat = new Intl.NumberFormat("en-US");

/** A number with thousands separators, e.g. 125000 → 125,000. */
export function bnNum(n: number): string {
  return numberFormat.format(n);
}

/** The language of a text that may be Bangla on an English page, so screen readers pronounce it right. */
export function langOf(text: string | null | undefined): "bn" | undefined {
  // Letters only: the ৳ sign is in the same block but stands in English text too.
  return text && /[\u0985-\u09b9]/.test(text) ? "bn" : undefined;
}

/** Order and phone numbers are shown as they are. */
export function bnDigits(s: string): string {
  return s;
}

/** The shop runs on Bangladesh time, whatever timezone the server is in (Vercel runs in UTC). */
const DHAKA = "Asia/Dhaka";

/** e.g. 9 December 2026 */
export function bnDate(iso: string | Date, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: DHAKA,
    ...opts,
  });
}

/** e.g. 9 Dec 2026, 16:30 */
export function bnDateTime(iso: string | Date): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
    timeZone: DHAKA,
  });
}

/** "1 order", "3 orders": a count with its word in the right form. */
export function countOf(n: number, one: string, many = `${one}s`): string {
  return `${bnNum(n)} ${n === 1 ? one : many}`;
}
