import type { Brand } from "@/config/brand";

/** Converts brand colours into CSS custom properties consumed by globals.css. */
export function brandCssVariables(brand: Brand): Record<string, string> {
  const c = brand.colors;
  return {
    "--brand-primary": c.primary,
    "--brand-primary-foreground": c.primaryForeground,
    "--brand-accent": c.accent,
    "--brand-accent-foreground": c.accentForeground,
    "--brand-surface": c.surface,
    "--brand-ink": c.ink,
    "--brand-sale": c.sale,
  };
}

/** Relative luminance contrast ratio (WCAG 2.x) between two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
