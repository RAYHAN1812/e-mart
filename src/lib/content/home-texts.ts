/**
 * Texts of a homepage section. A text nobody touched shows the standard wording. Once staff edit a section's texts
 * (`blank_hides`), a text they emptied stays empty and is not shown.
 */
export function ownText(config: Record<string, unknown>, key: string): string | undefined {
  const v = config[key];
  if (typeof v !== "string") return undefined;
  return v.trim() || (config.blank_hides ? "" : undefined);
}

/** The section's texts after one was typed, or put back to the standard wording (no `value`). Blanks from before `blank_hides` meant "standard wording", so they go. */
export function withText(
  config: Record<string, unknown>,
  keys: string[],
  key: string,
  value: string | undefined,
): Record<string, unknown> {
  const kept = Object.entries(config).filter(
    ([k]) => k !== key && (!keys.includes(k) || ownText(config, k) !== undefined),
  );
  return { ...Object.fromEntries(kept), ...(value === undefined ? {} : { [key]: value }), blank_hides: true };
}
