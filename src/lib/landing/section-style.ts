import type { LandingTheme, LayoutSection, SectionStyle } from "./config";

const RADIUS = { none: "0", small: "0.5rem", large: "1.75rem" } as const;
const SHADOW = {
  none: "none",
  soft: "0 6px 20px rgb(0 0 0 / 0.07)",
  strong: "0 14px 40px rgb(0 0 0 / 0.18)",
} as const;
const HOVER = {
  lift: "transform:translateY(-2px);opacity:.95",
  darken: "filter:brightness(.9)",
  grow: "transform:scale(1.03)",
  none: "",
} as const;

/** Colours the page's own elements read, set once on the page root. */
export function landingVars(t: LandingTheme): Record<string, string> {
  return {
    "--lp-bg": t.bg_color,
    "--lp-card": t.card_bg_color,
    "--lp-text": t.text_color,
    "--lp-muted": t.muted_color,
    "--lp-accent": t.accent_color,
    "--lp-secondary": t.secondary_color ?? t.accent_color,
    "--lp-cta": t.cta_bg_color,
    "--lp-cta-ink": t.cta_text_color,
    "--lp-border": t.border_color ?? "rgb(0 0 0 / 0.1)",
    ...(t.price_color ? { "--lp-price": t.price_color } : {}),
  };
}

/** Section ids are made by the editor (letters, digits, dashes). Anything else gets no rules. */
const safeId = (id: string) => /^[A-Za-z0-9_-]{1,60}$/.test(id);

/**
 * CSS for the theme's shapes and each section's columns and alignment. Only fixed keywords, checked ids and whole
 * numbers reach this string, so it is safe to place in a style tag. Settings left on automatic emit nothing.
 */
export function landingStyleCss(
  t: LandingTheme,
  sections: Pick<LayoutSection, "id" | "style">[],
  scope = ".lp-root",
): string {
  const out: string[] = [
    `${scope} .lp-btn{transition:transform .15s,filter .15s,opacity .15s}`,
    `${scope} .lp-price{color:var(--lp-price,var(--sale))}`,
  ];
  const card = [
    t.radius !== "auto" ? `border-radius:${RADIUS[t.radius]}` : "",
    t.shadow !== "auto" ? `box-shadow:${SHADOW[t.shadow]}` : "",
  ].filter(Boolean);
  if (card.length) out.push(`${scope} .lp-card{${card.join(";")}}`);
  if (t.button_shape !== "auto")
    out.push(`${scope} .lp-btn{border-radius:${t.button_shape === "pill" ? "999px" : "0.25rem"}}`);
  if (HOVER[t.button_hover]) {
    out.push(
      `@media (hover:hover) and (prefers-reduced-motion:no-preference){${scope} .lp-btn:hover{${HOVER[t.button_hover]}}}`,
    );
  }
  for (const s of sections) {
    if (!safeId(s.id)) continue;
    const sel = `${scope} [data-sec="${s.id}"]`;
    const st = s.style;
    const cols = (n: number) => `${sel} .lp-grid{grid-template-columns:repeat(${n},minmax(0,1fr))}`;
    if (st.cols_mobile) out.push(`@media (max-width:639.98px){${cols(st.cols_mobile)}}`);
    if (st.cols_tablet) out.push(`@media (min-width:640px) and (max-width:1023.98px){${cols(st.cols_tablet)}}`);
    if (st.cols_desktop) out.push(`@media (min-width:1024px){${cols(st.cols_desktop)}}`);
    if (st.align !== "auto") {
      const flex = { left: "flex-start", center: "center", right: "flex-end" }[st.align];
      out.push(`${sel} .lp-text{text-align:${st.align}}`, `${sel} .lp-actions{justify-content:${flex}}`);
    }
  }
  return out.join("\n");
}

export const hasBackground = (st: SectionStyle) => Boolean(st.bg_color || st.bg_image_path);

export const WIDTH_CLASS = { narrow: "max-w-3xl", normal: "max-w-5xl", wide: "max-w-7xl" } as const;
export const SPACING_CLASS = {
  compact: "space-y-5 sm:space-y-6",
  normal: "space-y-8 sm:space-y-10",
  relaxed: "space-y-12 sm:space-y-20",
} as const;
const PADDING_CLASS = { none: "", small: "py-4 sm:py-6", medium: "py-8 sm:py-12", large: "py-12 sm:py-20" } as const;
export const paddingClass = (st: SectionStyle) =>
  PADDING_CLASS[st.padding === "auto" ? (hasBackground(st) ? "medium" : "none") : st.padding];

/** WCAG contrast ratio of two hex colours, 1 to 21. Used to warn in the editor. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
