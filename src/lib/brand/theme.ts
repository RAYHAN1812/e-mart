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
    "--brand-muted-text": c.muted,
    "--brand-border": c.border,
    "--brand-panel": c.panel,
  };
}

/** Why these colours can't be used together, or null. Checked in the form while choosing and again when saving. */
export function colourProblem(c: Brand["colors"]): string | null {
  const pairs: [string, string, string][] = [
    [
      c.primaryForeground,
      c.primary,
      "The text on the main colour is hard to read: the main colour is too light for it.",
    ],
    [c.primary, c.panel, "The main colour is too light: links and prices in it would be hard to read on the cards."],
    [c.accentForeground, c.accent, "The text on the highlight colour is hard to read."],
    ["#FFFFFF", c.sale, "The sale colour is too light for white text. Choose a darker shade."],
    [c.ink, c.surface, "The main text is hard to read on the page background."],
    [c.ink, c.panel, "The main text is hard to read on the cards."],
    [c.muted, c.surface, "The secondary text is hard to read on the page background."],
    [c.muted, c.panel, "The secondary text is hard to read on the cards."],
  ];
  return pairs.find(([a, b]) => contrastRatio(a, b) < 4.5)?.[2] ?? null;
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
