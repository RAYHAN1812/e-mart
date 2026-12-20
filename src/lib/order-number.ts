/** Customer and admin display of an order number: new numbers are digits ("10001") shown as "#10001"; older ones (SM-261219-00007) stay as they are. */
export function displayOrderNumber(n: string | null | undefined): string {
  const v = String(n ?? "").trim();
  return /^\d+$/.test(v) ? `#${v}` : v;
}

/** Accepts what a customer types ("#10001", " 10001 ") and returns the stored form. */
export function parseOrderNumber(input: string): string {
  return input.trim().replace(/^#\s*/, "");
}
