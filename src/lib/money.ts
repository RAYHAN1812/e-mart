/** All money is stored as integer paisa (1 taka = 100 paisa) to avoid float errors. */
export type Paisa = number;

export function toPaisa(taka: number): Paisa {
  return Math.round(taka * 100);
}

// Bengali digits with South Asian grouping: ৳১,২৫,০০০.
const formatter = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** Formats paisa as Bangladeshi taka in Bengali digits with South Asian grouping, e.g. ৳১,২৫,০০০. */
export function formatBDT(amount: Paisa, symbol = "৳"): string {
  if (!Number.isInteger(amount)) throw new Error("Amount must be integer paisa");
  const sign = amount < 0 ? "-" : "";
  return `${sign}${symbol}${formatter.format(Math.abs(amount) / 100)}`;
}

export function discountPercent(regular: Paisa, sale: Paisa): number {
  if (regular <= 0 || sale >= regular) return 0;
  return Math.round(((regular - sale) / regular) * 100);
}
