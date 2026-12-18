/**
 * Strict, dependency-free rich text utilities for landing pages.
 * Stores a small allowlisted HTML subset (bold, italic, underline, mark, color,
 * background highlight, alignment, line breaks, paragraphs, simple lists) and
 * parses it into a safe AST so React renders real elements without
 * `dangerouslySetInnerHTML`.
 */

export type RichNode =
  | { type: "text"; value: string }
  | {
      type: "element";
      tag: "b" | "i" | "u" | "mark" | "br" | "p" | "ul" | "ol" | "li" | "span";
      color?: string;
      bg?: string;
      align?: "left" | "center" | "right";
      children: RichNode[];
    };

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SHORT_HEX = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/;
const RGB_COLOR = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i;

function normalizeColor(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const v = raw.trim();
  if (HEX_COLOR.test(v)) return v.toUpperCase();
  const s = SHORT_HEX.exec(v);
  if (s) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  const rgb = RGB_COLOR.exec(v);
  if (rgb) {
    const [r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    if (r <= 255 && g <= 255 && b <= 255) {
      return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    }
  }
  return undefined;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    });
}

function mapTag(rawTag: string): RichNode["type"] extends never ? never : ElementTag | null {
  const t = rawTag.toLowerCase();
  if (t === "b" || t === "strong") return "b";
  if (t === "i" || t === "em") return "i";
  if (t === "u") return "u";
  if (t === "mark") return "mark";
  if (t === "br") return "br";
  if (t === "p" || t === "div") return "p";
  if (t === "ul") return "ul";
  if (t === "ol") return "ol";
  if (t === "li") return "li";
  if (t === "span" || t === "font") return "span";
  return null;
}

type ElementTag = "b" | "i" | "u" | "mark" | "br" | "p" | "ul" | "ol" | "li" | "span";

function parseSafeAttrs(
  rawTag: string,
  attrString: string,
): {
  color?: string;
  bg?: string;
  align?: "left" | "center" | "right";
} {
  const out: { color?: string; bg?: string; align?: "left" | "center" | "right" } = {};
  const styleMatch = /style\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrString);
  const style = styleMatch ? (styleMatch[1] ?? styleMatch[2] ?? styleMatch[3] ?? "") : "";
  if (style) {
    for (const decl of style.split(";")) {
      const idx = decl.indexOf(":");
      if (idx === -1) continue;
      const prop = decl.slice(0, idx).trim().toLowerCase();
      const val = decl.slice(idx + 1).trim();
      if (prop === "color") {
        const c = normalizeColor(val);
        if (c) out.color = c;
      } else if (prop === "background-color" || prop === "background") {
        const c = normalizeColor(val);
        if (c) out.bg = c;
      } else if (prop === "text-align") {
        const a = val.toLowerCase();
        if (a === "left" || a === "center" || a === "right") out.align = a;
      }
    }
  }
  if (rawTag.toLowerCase() === "font") {
    const colorMatch = /color\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrString);
    const c = normalizeColor(colorMatch ? (colorMatch[1] ?? colorMatch[2] ?? colorMatch[3]) : undefined);
    if (c && !out.color) out.color = c;
  }
  const alignMatch = /data-align\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrString);
  const alignVal = (alignMatch ? (alignMatch[1] ?? alignMatch[2] ?? alignMatch[3]) : "")?.toLowerCase();
  if (!out.align && (alignVal === "left" || alignVal === "center" || alignVal === "right")) {
    out.align = alignVal;
  }
  return out;
}

const VOID_OR_DROP_CONTENT = /<(script|style|iframe|object|embed|svg|math|textarea|title)\b[\s\S]*?<\/\1>/gi;
const TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;

/** Parses allowlisted HTML into a safe AST. Unknown tags are unwrapped (text kept). */
export function parseRichText(input: string | null | undefined): RichNode[] {
  if (!input) return [];
  const cleaned = input.replace(VOID_OR_DROP_CONTENT, "");
  const root: { tag: "root"; children: RichNode[] } = { tag: "root", children: [] };
  const stack: (
    | { tag: ElementTag; color?: string; bg?: string; align?: "left" | "center" | "right"; children: RichNode[] }
    | typeof root
  )[] = [root];
  const push = (node: RichNode) => {
    stack[stack.length - 1]!.children.push(node);
  };

  let lastIndex = 0;
  TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TAG_RE.exec(cleaned)) !== null) {
    if (m.index > lastIndex) {
      const txt = decodeEntities(cleaned.slice(lastIndex, m.index));
      if (txt) push({ type: "text", value: txt });
    }
    lastIndex = TAG_RE.lastIndex;
    const isClose = m[1] === "/";
    const rawTag = m[2] ?? "";
    const attrs = m[3] ?? "";
    const mapped = mapTag(rawTag);
    if (!mapped) continue;
    if (mapped === "br") {
      if (!isClose) push({ type: "element", tag: "br", children: [] });
      continue;
    }
    if (isClose) {
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i]!.tag === mapped) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const safeAttrs = parseSafeAttrs(rawTag, attrs);
    const el: Extract<RichNode, { type: "element" }> = {
      type: "element",
      tag: mapped,
      ...(safeAttrs.color ? { color: safeAttrs.color } : {}),
      ...(safeAttrs.bg ? { bg: safeAttrs.bg } : {}),
      ...(safeAttrs.align ? { align: safeAttrs.align } : {}),
      children: [],
    };
    push(el);
    stack.push(el);
  }
  if (lastIndex < cleaned.length) {
    const txt = decodeEntities(cleaned.slice(lastIndex));
    if (txt) push({ type: "text", value: txt });
  }
  return root.children;
}

function serializeNodes(nodes: RichNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === "text") return escapeHtml(n.value);
      if (n.tag === "br") return "<br>";
      const styles: string[] = [];
      if (n.color) styles.push(`color:${n.color}`);
      if (n.bg) styles.push(`background-color:${n.bg}`);
      if (n.align) styles.push(`text-align:${n.align}`);
      const inner = serializeNodes(n.children);
      if (n.tag === "span" && styles.length === 0) return inner;
      const attr = styles.length ? ` style="${styles.join(";")}"` : "";
      return `<${n.tag}${attr}>${inner}</${n.tag}>`;
    })
    .join("");
}

/** Sanitizes HTML to the safe allowlist subset. Returns empty string if no content remains. */
export function sanitizeRichText(input: string | null | undefined, maxLen = 4000): string {
  if (!input) return "";
  const sanitized = serializeNodes(parseRichText(input.slice(0, maxLen * 2))).trim();
  if (!stripRichText(sanitized)) return "";
  return sanitized.slice(0, maxLen);
}

/** Extracts plain text from rich HTML (for meta tags, titles, word counts, and legacy columns). */
export function stripRichText(input: string | null | undefined): string {
  if (!input) return "";
  const withBreaks = input
    .replace(VOID_OR_DROP_CONTENT, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li)>/gi, " ");
  const text = withBreaks.replace(/<[^>]+>/g, "");
  return decodeEntities(text).replace(/\s+/g, " ").trim();
}

/** Counts words in a rich text string (works for both English and Bangla text). */
export function countWords(input: string | null | undefined): number {
  const plain = stripRichText(input);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}
