import { Check, X } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { LandingIcon } from "@/components/landing/landing-icons";
import { bnNum } from "@/lib/bn";
import { buildVideoEmbedUrl, readableTextColor, type LayoutSection, type SectionItem } from "@/lib/landing/config";
import { mediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

const CARD = "lp-card border border-[var(--lp-border)]";
const cardStyle: CSSProperties = { backgroundColor: "var(--lp-card)", color: "var(--lp-text)" };
const muted: CSSProperties = { color: "var(--lp-muted)" };

const picture = (path: string) => (path ? mediaUrl(path, "site-media") : null);

function Picture({ item, sizes, className }: { item: Pictured; sizes: string; className?: string }) {
  const src = picture(item.image_path);
  if (!src) return null;
  return (
    <Image
      src={src}
      alt={item.image_alt}
      width={item.image_w ?? 800}
      height={item.image_h ?? 600}
      sizes={sizes}
      loading="lazy"
      className={cn("lp-media h-auto w-full rounded-xl object-cover", className)}
    />
  );
}
type Pictured = Pick<SectionItem, "image_path" | "image_alt" | "image_w" | "image_h">;

/** A YouTube or Facebook video. It loads only when the visitor gets near it, and never starts by itself. */
export function LandingVideo({ url, title }: { url: string; title: string }) {
  const src = buildVideoEmbedUrl(url);
  return src ? (
    <iframe
      src={src}
      title={title}
      className={`lp-media block aspect-video w-full rounded-2xl bg-black shadow-sm ${CARD}`}
      loading="lazy"
      allow="encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
    />
  ) : null;
}

const Icon = ({ name, accent }: { name: SectionItem["icon"]; accent: string }) =>
  name === "none" ? null : name === "tick" ? (
    <LandingIcon name="tick" className="shrink-0 text-xl leading-10" />
  ) : (
    <span
      className="grid size-10 shrink-0 place-items-center rounded-lg"
      style={{ backgroundColor: accent, color: readableTextColor(accent) }}
    >
      <LandingIcon name={name} className="size-5" />
    </span>
  );

const Title = ({ children }: { children: ReactNode }) =>
  children ? (
    <h3 data-part="item" className="lp-text text-base font-semibold break-words">
      {children}
    </h3>
  ) : null;
const Text = ({ children }: { children: ReactNode }) =>
  children ? (
    <p data-part="item_text" className="lp-text text-sm leading-relaxed break-words whitespace-pre-line" style={muted}>
      {children}
    </p>
  ) : null;

/** Whether an item has anything to show in this kind of section. */
const filled = (s: LayoutSection, i: SectionItem) =>
  s.type === "specs"
    ? Boolean(i.title && i.value)
    : Boolean(i.title || i.text || i.image_path || (s.type === "steps" && i.video_url));
export const shownItems = (s: LayoutSection) => s.items.filter((i) => filled(s, i));

/** The items of a specifications, box, steps, cards or comparison section. null when there is nothing to show. */
export function sectionItems(s: LayoutSection, accent: string): ReactNode {
  const items = shownItems(s);
  if (s.type === "compare") return comparison(s, accent);
  if (!items.length) return null;
  switch (s.type) {
    case "specs":
      return s.variant === "cards" ? (
        <dl className="lp-grid grid grid-cols-2 gap-3 lg:grid-cols-3">
          {items.map((i) => (
            <div key={i.id} className={`flex min-w-0 items-start gap-3 rounded-xl p-3.5 ${CARD}`} style={cardStyle}>
              <Icon name={i.icon} accent={accent} />
              <div className="min-w-0">
                <dt data-part="item" className="text-xs break-words" style={muted}>
                  {i.title}
                </dt>
                <dd data-part="item_text" className="text-base font-semibold break-words">
                  {specValue(i)}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      ) : (
        <div className={`overflow-hidden rounded-xl ${CARD}`} style={cardStyle}>
          <table className="w-full table-fixed text-start text-sm sm:text-base">
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className="border-b border-[var(--lp-border)] last:border-0">
                  <th
                    scope="row"
                    data-part="item"
                    className="w-2/5 px-4 py-3 text-start align-top font-semibold break-words"
                    style={{ backgroundColor: "var(--lp-bg)" }}
                  >
                    {i.icon === "none" ? null : (
                      <LandingIcon name={i.icon} className="me-2 inline-block size-4 align-[-2px]" />
                    )}
                    {i.title}
                  </th>
                  <td data-part="item_text" className="px-4 py-3 align-top break-words">
                    {specValue(i)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "box":
      return (
        <ul className="lp-grid grid gap-3 sm:grid-cols-2">
          {items.map((i) => (
            <li key={i.id} className={`flex min-w-0 items-start gap-3 rounded-xl p-3.5 ${CARD}`} style={cardStyle}>
              {picture(i.image_path) ? (
                <div className="w-20 shrink-0 sm:w-24">
                  <Picture item={i} sizes="96px" className="aspect-square rounded-lg" />
                </div>
              ) : (
                <Icon name={i.icon} accent={accent} />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <Title>
                  {i.quantity ? <span className="tabular-nums">{bnNum(i.quantity)} × </span> : null}
                  {i.title}
                </Title>
                <Text>{i.text}</Text>
              </div>
            </li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <ol className="lp-grid grid gap-4">
          {items.map((i, n) => (
            <li key={i.id} className={`min-w-0 space-y-3 rounded-xl p-4 ${CARD}`} style={cardStyle}>
              <div className="flex items-start gap-3">
                {s.variant === "icons" && i.icon !== "none" ? (
                  <Icon name={i.icon} accent={accent} />
                ) : (
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-full text-lg font-bold tabular-nums"
                    style={{ backgroundColor: accent, color: readableTextColor(accent) }}
                  >
                    {bnNum(n + 1)}
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <Title>{i.title}</Title>
                  <Text>{i.text}</Text>
                </div>
              </div>
              <Picture item={i} sizes="(min-width: 640px) 480px, 100vw" />
              {i.video_url ? <LandingVideo url={i.video_url} title={i.title || `Step ${n + 1}`} /> : null}
            </li>
          ))}
        </ol>
      );
    default:
      return (
        <ul className="lp-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <li key={i.id} className={`min-w-0 space-y-3 rounded-xl p-4 ${CARD}`} style={cardStyle}>
              <Picture item={i} sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw" />
              <div className="flex items-start gap-3">
                <Icon name={i.icon} accent={accent} />
                <div className="min-w-0 flex-1 space-y-1">
                  <Title>{i.title}</Title>
                  <Text>{i.text}</Text>
                </div>
              </div>
            </li>
          ))}
        </ul>
      );
  }
}

const specValue = (i: SectionItem) => [i.value, i.unit].filter(Boolean).join(" ");

const YES = new Set(["yes", "হ্যাঁ", "✓"]);
const NO = new Set(["no", "না", "✗"]);
const cell = (v = "") => {
  const t = v.trim().toLowerCase();
  if (YES.has(t)) return <Check className="mx-auto size-5 text-emerald-700" role="img" aria-label="হ্যাঁ" />;
  if (NO.has(t)) return <X className="mx-auto size-5 text-red-700" role="img" aria-label="না" />;
  return v || "–";
};

function comparison(s: LayoutSection, accent: string): ReactNode {
  const { columns, rows } = s.compare;
  const shown = rows.filter((r) => r.label || r.cells.some(Boolean));
  if (!columns.length || !shown.length) return null;
  const mark = (on: boolean): CSSProperties | undefined => (on ? { backgroundColor: `${accent}14` } : undefined);
  return (
    // Wide tables scroll inside their own box, so the page itself never moves sideways.
    <div
      className={`overflow-x-auto rounded-xl ${CARD}`}
      style={cardStyle}
      tabIndex={0}
      role="group"
      aria-label={s.title || "Comparison"}
    >
      <table className="w-full text-center text-sm sm:text-base" style={{ minWidth: 120 + columns.length * 110 }}>
        <thead>
          <tr className="border-b border-[var(--lp-border)]">
            <td />
            {columns.map((c) => (
              <th
                key={c.id}
                scope="col"
                data-part="item"
                className="px-3 py-3 font-bold break-words"
                style={c.highlight ? { backgroundColor: accent, color: readableTextColor(accent) } : undefined}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id} className="border-b border-[var(--lp-border)] last:border-0">
              <th scope="row" data-part="item" className="px-3 py-3 text-start font-semibold break-words">
                {r.label}
              </th>
              {columns.map((c, n) => (
                <td key={c.id} data-part="item_text" className="px-3 py-3 break-words" style={mark(c.highlight)}>
                  {cell(r.cells[n])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
