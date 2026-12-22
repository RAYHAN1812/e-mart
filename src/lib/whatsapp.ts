/** wa.me wants the number with country code and no symbols: 01XXXXXXXXX becomes 8801XXXXXXXXX. */
export function whatsappLink(number: string, text = ""): string | null {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.startsWith("880") ? digits : digits.startsWith("0") ? `88${digits}` : digits;
  return `https://wa.me/${full}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
