import type { CSSProperties } from "react";

/** Display settings the owner can set per product text. Stored in products.text_style (jsonb). */
export type TextStyle = {
  size?: number;
  color?: string;
  align?: "left" | "center" | "right";
  bold?: boolean;
  hidden?: boolean;
};
export const STYLE_KEYS = ["name", "description"] as const;
export type StyleKey = (typeof STYLE_KEYS)[number];
export type TextStyles = Partial<Record<StyleKey, TextStyle>>;

export const SIZE_MIN = 12;
export const SIZE_MAX = 48;

/** Keeps only known keys with safe values, so nothing odd from the database or the form reaches the page. */
export function cleanStyles(raw: unknown): TextStyles {
  const out: TextStyles = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of STYLE_KEYS) {
    const r = (raw as Record<string, unknown>)[key];
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const s: TextStyle = {};
    if (typeof o.size === "number" && Number.isFinite(o.size))
      s.size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, Math.round(o.size)));
    if (typeof o.color === "string" && /^#[0-9a-fA-F]{6}$/.test(o.color)) s.color = o.color;
    if (o.align === "left" || o.align === "center" || o.align === "right") s.align = o.align;
    if (typeof o.bold === "boolean") s.bold = o.bold;
    if (o.hidden === true) s.hidden = true;
    if (Object.keys(s).length) out[key] = s;
  }
  return out;
}

export function styleCss(s?: TextStyle): CSSProperties | undefined {
  if (!s) return undefined;
  return {
    ...(s.size ? { fontSize: `${s.size}px`, lineHeight: 1.35 } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(s.align ? { textAlign: s.align } : {}),
    ...(s.bold === undefined ? {} : { fontWeight: s.bold ? 700 : 400 }),
  };
}
