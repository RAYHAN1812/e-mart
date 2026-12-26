/**
 * The fonts the owner can choose from. A fixed list: arbitrary font URLs are never accepted.
 * The font files themselves are declared in src/app/fonts.ts with next/font/google and self-hosted by Next.js.
 */
export const BENGALI_FONTS = [
  { id: "hind-siliguri", label: "Hind Siliguri" },
  { id: "anek-bangla", label: "Anek Bangla" },
  { id: "noto-sans-bengali", label: "Noto Sans Bengali" },
  { id: "noto-serif-bengali", label: "Noto Serif Bengali" },
  { id: "baloo-da-2", label: "Baloo Da 2" },
] as const;

export const ENGLISH_FONTS = [
  { id: "inter", label: "Inter" },
  { id: "roboto", label: "Roboto" },
  { id: "poppins", label: "Poppins" },
  { id: "open-sans", label: "Open Sans" },
  { id: "lato", label: "Lato" },
  { id: "montserrat", label: "Montserrat" },
  { id: "noto-sans", label: "Noto Sans" },
  { id: "nunito", label: "Nunito" },
  { id: "manrope", label: "Manrope" },
] as const;

export const FONT_WEIGHTS = [400, 500, 600, 700] as const;

export type BengaliFontId = (typeof BENGALI_FONTS)[number]["id"];
export type EnglishFontId = (typeof ENGLISH_FONTS)[number]["id"];

/** null means "keep the current site fonts" (Hind Siliguri for text, Noto Sans Bengali for headings). */
export type Typography = {
  bengali: BengaliFontId | null;
  english: EnglishFontId | null;
  /** Looks of single kinds of text; only what staff chose is stored. */
  styles?: TextLooks;
};

export type TextLook = {
  font?: string;
  sizeDesktop?: number;
  sizeMobile?: number;
  weight?: number;
  /** Percent of the font size. */
  lineHeight?: number;
  /** Hundredths of the font size. */
  letterSpacing?: number;
  align?: "left" | "center" | "right";
  color?: string;
};
export type LookField = keyof TextLook;
export const LOOK_LIMITS = {
  sizeDesktop: [12, 64],
  sizeMobile: [12, 48],
  lineHeight: [100, 220],
  letterSpacing: [-5, 20],
} as const;

const TEXT: LookField[] = ["font", "weight", "lineHeight", "letterSpacing", "color"];
const SIZES: LookField[] = ["sizeDesktop", "sizeMobile"];
/** `css` picks the text; `sizeCss` is where the sizes go when that is narrower. */
export const TEXT_ROLES = [
  {
    id: "pageTitle",
    label: "Page titles",
    hint: "The large title at the top of a page, such as All products.",
    css: ":where(.theme-store main) h1:not(.t-name)",
    fields: [...TEXT, ...SIZES, "align"],
  },
  {
    id: "heading",
    label: "Section headings",
    hint: "Headings on the homepage and inside pages.",
    css: ":where(.theme-store main) h2",
    fields: [...TEXT, ...SIZES, "align"],
  },
  {
    id: "body",
    label: "Body text",
    hint: "Normal text in pages. Its font is chosen above and its colour under Colours.",
    css: ":where(.theme-store) main",
    fields: [...SIZES, "lineHeight", "letterSpacing"],
  },
  {
    id: "productTitle",
    label: "Product titles",
    hint: "On cards and product pages. The sizes are for the product page; cards on All Products have their own above.",
    css: ".t-title",
    sizeCss: ".t-name",
    fields: [...TEXT, ...SIZES, "align"],
  },
  {
    id: "price",
    label: "Prices",
    hint: "On cards and product pages. The sizes are for the product page. A price is never changed, only its look.",
    css: ".t-price",
    sizeCss: ".t-amount .t-price",
    fields: ["font", "weight", "letterSpacing", "color", ...SIZES],
  },
  {
    id: "button",
    label: "Buttons",
    hint: "The sizes and colours of the product buttons are set under Product buttons.",
    css: ":where(.theme-store main) :is([data-slot=button],.pbtn,.t-btn)",
    fields: ["font", "letterSpacing"],
  },
] as const satisfies { id: string; label: string; hint: string; css: string; sizeCss?: string; fields: LookField[] }[];
export type RoleId = (typeof TEXT_ROLES)[number]["id"];
export type TextLooks = Partial<Record<RoleId, TextLook>>;

const ANY_FONT: string[] = [...BENGALI_FONTS, ...ENGLISH_FONTS].map((f) => f.id);

function parseLooks(raw: unknown): TextLooks {
  const all = raw && typeof raw === "object" ? (raw as Record<string, Record<string, unknown>>) : {};
  const out: TextLooks = {};
  for (const role of TEXT_ROLES) {
    const v = all[role.id] ?? {};
    const look: Record<string, unknown> = {};
    for (const f of role.fields as readonly LookField[]) {
      const x = v[f];
      const ok =
        f === "font"
          ? ANY_FONT.includes(x as string)
          : f === "color"
            ? typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x)
            : f === "align"
              ? ["left", "center", "right"].includes(x as string)
              : f === "weight"
                ? (FONT_WEIGHTS as readonly unknown[]).includes(x)
                : Number.isInteger(x) && (x as number) >= LOOK_LIMITS[f][0] && (x as number) <= LOOK_LIMITS[f][1];
      if (ok) look[f] = x;
    }
    if (Object.keys(look).length) out[role.id] = look as TextLook;
  }
  return out;
}

/** The font of one kind of text. Letters it doesn't have, such as Bangla in an English font, come from the site font. */
export const lookFont = (id: string) => `var(--f-${id}), var(--font-body), system-ui, sans-serif`;

/** The rules for the storefront. Every value was checked: a listed font, a number in range or a #rrggbb colour. */
export function typographyCss(t: Typography): string {
  let css = "";
  for (const role of TEXT_ROLES) {
    const l = t.styles?.[role.id];
    if (!l) continue;
    const sizeCss = "sizeCss" in role ? role.sizeCss : role.css;
    // Small text follows the size of the normal text.
    const size = (px: number) =>
      role.id === "body" ? `--text-base:${px}px;--text-sm:${px * 0.875}px;font-size:${px}px` : `font-size:${px}px`;
    const rules = [
      l.font && `font-family:${lookFont(l.font)}`,
      l.weight && `font-weight:${l.weight}`,
      l.lineHeight &&
        `line-height:${l.lineHeight / 100}${role.id === "body" ? `;--text-base--line-height:${l.lineHeight / 100};--text-sm--line-height:${l.lineHeight / 100}` : ""}`,
      l.letterSpacing != null && `letter-spacing:${l.letterSpacing / 100}em`,
      l.align && `text-align:${l.align}`,
      l.color && `color:${l.color}`,
    ].filter(Boolean);
    if (rules.length) css += `${role.css}{${rules.join(";")}}`;
    if (l.sizeMobile) css += `@media(max-width:767.98px){${sizeCss}{${size(l.sizeMobile)}}}`;
    if (l.sizeDesktop) css += `@media(min-width:768px){${sizeCss}{${size(l.sizeDesktop)}}}`;
  }
  return css;
}

export const TYPOGRAPHY_KEY = "site.typography";
export const TYPOGRAPHY_CACHE_TAG = "settings:typography";
export const DEFAULT_TYPOGRAPHY: Typography = { bengali: null, english: null };

export function parseTypography(raw: unknown): Typography {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bn = BENGALI_FONTS.find((f) => f.id === o.bengali)?.id ?? null;
  const en = ENGLISH_FONTS.find((f) => f.id === o.english)?.id ?? null;
  const styles = parseLooks(o.styles);
  return { bengali: bn, english: en, ...(Object.keys(styles).length ? { styles } : {}) };
}
