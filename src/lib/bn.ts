/** Bangla formatting helpers. The storefront is Bangla only, so every number and date goes through here. */

const numberFormat = new Intl.NumberFormat("bn-BD");

/** A number in Bengali digits, e.g. 64 → ৬৪. */
export function bnNum(n: number): string {
  return numberFormat.format(n);
}

/** Replaces Latin digits inside a string (an order number, a phone number) with Bengali digits. */
export function bnDigits(s: string): string {
  return s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
}

/** e.g. ৯ ডিসেম্বর, ২০২৬ */
export function bnDate(iso: string | Date, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Date(iso).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric", ...opts });
}

/** e.g. ৯ ডিসে, ২০২৬, ১৬:৩০ */
export function bnDateTime(iso: string | Date): string {
  return new Date(iso).toLocaleString("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
  });
}
