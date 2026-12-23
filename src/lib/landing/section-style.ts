import type { CheckoutDevice, DeviceLook, LandingCheckout, LandingTheme, LayoutSection, SectionStyle } from "./config";
import { fontStack } from "./typography";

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

/** The page changes from its phone to its larger look here, like Tailwind's `sm`. */
const PHONE = "@media (max-width:639.98px)";
const LARGER = "@media (min-width:640px)";
const FLEX = { left: "flex-start", center: "center", right: "flex-end" } as const;

const px = (prop: string, n: number | null) => (n === null ? "" : `${prop}:${n}px`);
const block = (sel: string, ...rules: string[]) => {
  const body = rules.filter(Boolean).join(";");
  return body ? `${sel}{${body}}` : "";
};

const BTN_SIZE = {
  small: "min-height:2.75rem;padding:.25rem 1.25rem;font-size:.875rem",
  medium: "min-height:3rem;padding:.375rem 2rem;font-size:1rem",
  large: "min-height:3.75rem;padding:.5rem 2.5rem;font-size:1.25rem",
} as const;
const BTN_SHAPE = { square: "0.25rem", rounded: "0.75rem", pill: "999px" } as const;

/** One section's own look on one kind of screen. `sel` is the section. */
function deviceCss(sel: string, d: DeviceLook): string {
  const media = `${sel} .lp-media`;
  const side = d.img_position === "left" || d.img_position === "right" ? d.img_position : null;
  const sized = d.img_height !== null || d.img_ratio !== null;
  return [
    block(
      sel,
      px("margin-top", d.margin_top),
      px("margin-bottom", d.margin_bottom),
      d.text_color ? `color:${d.text_color}!important` : "",
    ),
    d.bg_color ? block(`${sel} [data-bg]`, `background-color:${d.bg_color}!important`) : "",
    block(`${sel}[data-pad],${sel} [data-pad]`, px("padding-top", d.pad_top), px("padding-bottom", d.pad_bottom)),
    block(`${sel} [data-wrap]`, px("padding-inline", d.pad_side), px("max-width", d.content_width)),
    d.gap === null
      ? ""
      : `${sel} [data-body]>div>:not(:last-child){margin-block:0 ${d.gap}px}${sel} .lp-grid{gap:${d.gap}px}`,
    d.align ? `${sel} .lp-text{text-align:${d.align}}${sel} .lp-actions{justify-content:${FLEX[d.align]}}` : "",
    block(
      media,
      d.img_width === null
        ? ""
        : `width:${d.img_width}%;margin-inline:${side === "left" ? "0 auto" : side === "right" ? "auto 0" : "auto"}`,
      d.img_height !== null
        ? `height:${d.img_height}px;aspect-ratio:auto`
        : d.img_ratio
          ? `height:auto;aspect-ratio:${d.img_ratio}`
          : "",
    ),
    block(
      `${media} img,${sel} img.lp-media`,
      d.img_fit ? `object-fit:${d.img_fit}` : sized ? "object-fit:cover" : "",
      d.img_position ? `object-position:${d.img_position}` : "",
    ),
    block(
      `${sel} .lp-actions .lp-btn`,
      d.btn_size ? BTN_SIZE[d.btn_size] : "",
      d.btn_width === "full"
        ? "width:100%;justify-content:center"
        : d.btn_width === "half"
          ? "width:50%;justify-content:center"
          : "",
      d.btn_shape ? `border-radius:${BTN_SHAPE[d.btn_shape]}` : "",
    ),
    d.btn_align ? block(`${sel} .lp-actions`, `justify-content:${FLEX[d.btn_align]}`) : "",
  ].join("");
}

const INPUTS = 'input:not([type="radio"]),textarea,[data-co=prefix]';

function checkoutDeviceCss(sel: string, d: CheckoutDevice): string {
  return [
    block(`${sel} :is([data-co=fields],[data-co=box])`, px("padding", d.padding)),
    d.field_gap === null ? "" : `${sel} [data-co=fields]>:not(:last-child){margin-block:0 ${d.field_gap}px}`,
    block(`${sel} :is(${INPUTS})`, px("font-size", d.input_size)),
    block(`${sel} :is(input:not([type="radio"]),[data-co=prefix])`, px("height", d.input_height)),
    block(`${sel} :is([data-co=fields] label[for],legend)`, px("font-size", d.label_size)),
    block(`${sel} [data-co=heading]`, px("font-size", d.heading_size)),
    block(`${sel} button[type=submit]`, px("font-size", d.button_size), px("height", d.button_height)),
    d.align
      ? block(
          `${sel} :is([data-co=heading],[data-co=text],[data-co=fields] label[for],legend)`,
          `text-align:${d.align}`,
          "display:block",
          "width:100%",
        )
      : "",
  ].join("");
}

/** The look of the order form. Like the rest of this file, only checked colours, font ids and whole numbers get in. */
export function landingCheckoutCss(c: LandingCheckout, scope = ".lp-root"): string {
  const sel = `${scope} .lp-checkout`;
  const box = `${sel} :is([data-co=fields],[data-co=box])`;
  return [
    block(
      sel,
      c.form_bg ? `background-color:${c.form_bg}!important;padding:.75rem` : "",
      c.font ? `font-family:${fontStack(c.font)}` : "",
    ),
    c.font ? block(`${sel} :is(h2,label,legend,input,textarea,button,p,dl)`, "font-family:inherit") : "",
    c.form_bg ? block(box, "background-color:transparent") : "",
    c.text_color ? block(`${sel} :is([data-co],label,legend,dl,h2):not([role=alert])`, `color:${c.text_color}`) : "",
    block(
      `${sel} :is(${INPUTS})`,
      c.input_bg ? `background-color:${c.input_bg}` : "",
      c.input_text ? `color:${c.input_text}` : "",
      c.input_border ? `border-color:${c.input_border}` : "",
      px("border-width", c.border_width),
      px("border-radius", c.radius),
    ),
    // The +88 and the number are one box.
    c.radius === null
      ? ""
      : `${sel} [data-co=prefix]{border-start-end-radius:0;border-end-end-radius:0}${sel} [data-co=prefix]+input{border-start-start-radius:0;border-end-start-radius:0}${sel} [data-co=choice]{border-radius:${c.radius}px}`,
    c.border_width === null ? "" : block(`${sel} [data-co=prefix]`, "border-inline-end-width:0"),
    c.input_text ? block(`${sel} :is(input,textarea)::placeholder`, `color:${c.input_text}`, "opacity:.65") : "",
    c.input_bg || c.input_text
      ? block(
          `${sel} [data-co=choice]`,
          c.input_bg ? `background-color:${c.input_bg}` : "",
          c.input_text ? `color:${c.input_text}` : "",
        )
      : "",
    block(
      `${sel} button[type=submit]`,
      c.button_bg ? `background-color:${c.button_bg}` : "",
      c.button_color ? `color:${c.button_color}` : "",
      px("border-radius", c.button_radius),
    ),
    ...(
      [
        [PHONE, c.mobile],
        [LARGER, c.desktop],
      ] as const
    ).map(([media, d]) => {
      const rules = checkoutDeviceCss(sel, d);
      return rules ? `${media}{${rules}}` : "";
    }),
  ]
    .filter(Boolean)
    .join("\n");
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
      out.push(`${sel} .lp-text{text-align:${st.align}}`, `${sel} .lp-actions{justify-content:${FLEX[st.align]}}`);
    }
    const phone = deviceCss(sel, st.mobile);
    const larger = deviceCss(sel, st.desktop);
    if (phone) out.push(`${PHONE}{${phone}}`);
    if (larger) out.push(`${LARGER}{${larger}}`);
  }
  return out.join("\n");
}

export const hasBackground = (st: SectionStyle) =>
  Boolean(st.bg_color || st.bg_image_path || st.mobile.bg_color || st.desktop.bg_color);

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
