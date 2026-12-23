/** Turns saved Product Card & Grid settings into CSS. Light and zod-free: used by server and client components. */
import type { CSSProperties } from "react";
import type { GridLook } from "./defaults";

/** The look of product lists outside All Products: only when the owner chose it for the whole shop. */
export const shopLook = (look: GridLook | null) => (look?.pages === "all" ? look : null);

export type GridMode = "mobile" | "tablet" | "desktop";

const SHADOW = {
  none: "none",
  soft: "0 6px 24px -10px rgb(0 0 0/0.28)",
  medium: "0 10px 30px -8px rgb(0 0 0/0.38)",
  strong: "0 14px 40px -6px rgb(0 0 0/0.5)",
} as const;
const FAMILY = {
  default: undefined,
  display: "var(--font-display)",
  serif: "Georgia, 'Times New Roman', serif",
} as const;
const px = (n: number) => `${n}px`;

/** Class and CSS variables for the product list (`ul`). `mode` pins one screen size, for the admin preview. */
export function gridListProps(look: GridLook, mode?: GridMode) {
  const p = look.price;
  const style = {
    "--pr-m": px(p.regular.sizeMobile ?? p.regular.size),
    "--pr-d": px(p.regular.size),
    "--ps-m": px(p.sale.sizeMobile ?? p.sale.size),
    "--ps-d": px(p.sale.size),
    "--po-m": px(p.original.sizeMobile ?? p.original.size),
    "--po-d": px(p.original.size),
    "--g-cm": look.cols.mobile,
    "--g-ct": look.cols.tablet,
    "--g-cd": look.cols.desktop,
    "--g-gx": px(look.gap.x),
    "--g-gy": px(look.gap.y),
    "--g-gm": px(look.gap.mobile),
    "--t-fs-m": px(look.title.sizeMobile),
    "--t-fs-d": px(look.title.sizeDesktop),
    "--b-fs-m": px(look.button.sizeMobile),
    "--b-fs-d": px(look.button.sizeDesktop),
    "--b-h-m": px(look.button.heightMobile),
    "--b-h-d": px(look.button.heightDesktop),
    "--p-al": p.align === "center" ? "center" : p.align === "right" ? "flex-end" : "flex-start",
    "--c-sh": SHADOW[look.card.shadow],
    "--c-tr": `${look.card.transition}ms`,
  } as CSSProperties;
  return { className: `pgl${mode ? ` pgl-${mode}` : ""}`, style };
}

/** Inline styles for the pieces of one card. */
export function cardLook(look: GridLook, hasDiscount: boolean) {
  const c = look.card;
  const t = look.title;
  const pr = hasDiscount ? look.price.sale : look.price.regular;
  const b = look.button;
  const i = look.image;
  const d = look.discount;
  return {
    card: {
      padding: px(c.padding),
      borderRadius: px(c.radius),
      borderWidth: px(c.borderWidth),
      borderStyle: "solid",
      ...(c.bg ? { backgroundColor: c.bg } : {}),
      ...(c.border ? { borderColor: c.border } : {}),
    } as CSSProperties,
    /** The box around the picture, and the picture itself. */
    image: (i ? { aspectRatio: i.ratio, borderRadius: px(i.radius) } : {}) as CSSProperties,
    picture: (i ? { objectFit: i.fit, padding: px(i.padding) } : {}) as CSSProperties,
    discount: {
      ...(d?.bg ? { backgroundColor: d.bg } : {}),
      ...(d?.fg ? { color: d.fg } : {}),
    } as CSSProperties,
    showDiscount: d?.show !== false,
    title: {
      fontSize: "var(--t-fs)",
      fontWeight: t.weight,
      lineHeight: t.lineHeight / 100,
      textAlign: t.align,
      ...(t.color ? { color: t.color } : {}),
      ...(FAMILY[t.family] ? { fontFamily: FAMILY[t.family] } : {}),
    } as CSSProperties,
    price: {
      fontSize: hasDiscount ? "var(--ps)" : "var(--pr)",
      fontWeight: pr.weight,
      ...(pr.color ? { color: pr.color } : {}),
    } as CSSProperties,
    original: {
      fontSize: "var(--po)",
      fontWeight: look.price.original.weight,
      textDecoration: "line-through",
      ...(look.price.original.color ? { color: look.price.original.color } : {}),
    } as CSSProperties,
    button: {
      fontSize: "var(--b-fs)",
      fontWeight: b.weight,
      minHeight: "var(--b-h)",
      borderRadius: px(b.radius),
      paddingInline: px(b.padX),
      paddingBlock: px(b.padY),
      ...(b.bg ? { backgroundColor: b.bg, backgroundImage: "none" } : {}),
      ...(b.fg ? { color: b.fg } : {}),
    } as CSSProperties,
  };
}
