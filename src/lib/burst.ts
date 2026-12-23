const slots = new Map<string, { used: number; until: number }>();

/**
 * A brake on request floods that is counted in this server's own memory, so it costs no database call. Made for
 * addresses that are asked for on every key press. False means "too many right now".
 */
export function burst(key: string, max: number, seconds: number, now = Date.now()): boolean {
  const slot = slots.get(key);
  if (slot && slot.until > now) return ++slot.used <= max;
  if (slots.size >= 5000) for (const [k, s] of slots) if (s.until <= now) slots.delete(k);
  if (slots.size >= 5000) slots.clear();
  slots.set(key, { used: 1, until: now + seconds * 1000 });
  return true;
}
