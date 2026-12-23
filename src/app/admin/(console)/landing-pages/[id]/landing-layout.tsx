"use client";
import { ChevronDown, ChevronUp, Copy, GripVertical, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { RichTextEditor } from "@/components/landing/rich-text-editor";
import { PictureField } from "@/components/admin/picture-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  BUILTIN_SECTIONS,
  isCustomSection,
  type LandingConfig,
  type LayoutSection,
  type SectionType,
} from "@/lib/landing/config";
import {
  blankSection,
  currentTimeMs,
  inWindow,
  resolveLayout,
  SECTION_LABELS,
  SHOW_FLAG,
  sectionOn,
} from "@/lib/landing/layout";
import { cn } from "@/lib/utils";
import { fieldCls, makeId } from "./form-bits";
import type { PreviewProduct } from "./live-preview";
import { ProductBlockFields, SectionLook } from "./section-options";
import { SECTION_TEMPLATES } from "./section-templates";

type Builtin = (typeof BUILTIN_SECTIONS)[number];
const isBuiltin = (t: SectionType): t is Builtin => (BUILTIN_SECTIONS as readonly string[]).includes(t);
const MAX = 24;
/** Built-in sections whose heading is edited here. Features and showcase have their own rich text headings. */
const HEADING: Partial<Record<SectionType, string>> = {
  trust: "Heading (optional)",
  description: "Heading (optional)",
  reviews: "What customers say",
  faq: "Frequently asked questions",
  order: "Fill in the form below to order",
};

/**
 * Add, edit, copy, delete, turn on or off, style, schedule and reorder the sections under the hero. The order form can
 * move but cannot be removed or turned off. Turning a built-in section on or off also updates its older switch.
 */
export function LandingLayoutEditor({
  config,
  onChange,
  canWrite,
  products,
}: {
  config: LandingConfig;
  onChange: (next: { sections: LayoutSection[]; show: Partial<LandingConfig["sections"]> }) => void;
  canWrite: boolean;
  products: PreviewProduct[];
}) {
  const list = resolveLayout(config);
  const [now] = useState(currentTimeMs);
  const [adding, setAdding] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const items = useRef<HTMLOListElement>(null);

  const commit = (sections: LayoutSection[], show: Partial<LandingConfig["sections"]> = {}) =>
    onChange({ sections, show });
  const patch = (i: number, p: Partial<LayoutSection>) => {
    const s = list[i]!;
    commit(
      list.map((x, k) => (k === i ? { ...x, ...p } : x)),
      "enabled" in p && isBuiltin(s.type) ? { [SHOW_FLAG[s.type]]: Boolean(p.enabled) } : {},
    );
  };
  const moveTo = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= list.length) return;
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    commit(next);
  };
  const remove = (i: number) => {
    const s = list[i]!;
    const filled = s.title || s.body_html || s.image_path || s.product_ids.length;
    if (isCustomSection(s.type) && filled && !window.confirm("Delete this section and its content?")) return;
    commit(
      list.filter((_, k) => k !== i),
      isBuiltin(s.type) ? { [SHOW_FLAG[s.type]]: false } : {},
    );
  };
  const copy = (i: number) => {
    const s = structuredClone(list[i]!);
    const next = [...list];
    next.splice(i + 1, 0, { ...s, id: makeId(s.type) });
    commit(next);
  };
  const present = new Set(list.map((s) => s.type));
  const missing = BUILTIN_SECTIONS.filter((t) => !present.has(t));
  const full = list.length >= MAX;
  const add = () => {
    const ready = SECTION_TEMPLATES.find((t) => `ready:${t.id}` === adding);
    const type = adding as SectionType;
    const s = ready ? ready.make() : blankSection(type, isBuiltin(type) ? type : makeId(type));
    commit([...list, s], isBuiltin(s.type) ? { [SHOW_FLAG[s.type]]: true } : {});
    setAdding("");
  };

  // Dragging works with a mouse, pen or finger. The arrow buttons do the same for the keyboard.
  const onDrag = (e: React.PointerEvent) => {
    if (!dragging) return;
    const rows = [...(items.current?.children ?? [])] as HTMLElement[];
    const over = rows.findIndex((r) => {
      const b = r.getBoundingClientRect();
      return e.clientY >= b.top && e.clientY <= b.bottom;
    });
    const from = list.findIndex((s) => s.id === dragging);
    if (over === -1 || over === from) return;
    // Wait until the pointer passes the middle of the other row, so rows of different heights don't flicker.
    const b = rows[over]!.getBoundingClientRect();
    const past = over > from ? e.clientY > b.top + b.height / 2 : e.clientY < b.top + b.height / 2;
    if (past) moveTo(from, over);
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        The hero always comes first. Drag a section by its handle, or use the arrows. A section with nothing to show
        (for example no FAQs) stays hidden even when it is on.
      </p>
      <ol ref={items} className="space-y-2">
        {list.map((s, i) => {
          const required = s.type === "order";
          const custom = isCustomSection(s.type);
          const label = SECTION_LABELS[s.type];
          // Several sections can be of one kind, so their buttons are told apart by the heading.
          const named = s.title ? `${label} “${s.title}”` : label;
          const heading = HEADING[s.type];
          return (
            <li
              key={s.id}
              data-section={s.type}
              className={cn(
                "space-y-3 rounded-lg border bg-secondary/10 p-3",
                dragging === s.id && "border-primary bg-primary/5 shadow-md",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-label={`Drag ${named}`}
                  disabled={!canWrite}
                  className="grid size-8 cursor-grab touch-none place-items-center rounded text-muted-foreground hover:bg-secondary active:cursor-grabbing disabled:opacity-40"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDragging(s.id);
                    setOpen(null);
                  }}
                  onPointerMove={onDrag}
                  onPointerUp={() => setDragging(null)}
                  onPointerCancel={() => setDragging(null)}
                >
                  <GripVertical className="size-4" aria-hidden />
                </button>
                <span className="text-sm font-medium">{label}</span>
                {s.title ? <span className="max-w-48 truncate text-xs text-muted-foreground">“{s.title}”</span> : null}
                {!required && (s.starts_at || s.ends_at) && !inWindow(s, now) ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                    {s.ends_at && s.ends_at < new Date(now + 6 * 3600_000).toISOString().slice(0, 16)
                      ? "Ended"
                      : "Scheduled"}
                  </span>
                ) : null}
                <label className="ml-auto inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={required ? true : sectionOn(config, s)}
                    disabled={!canWrite || required}
                    aria-label={`Show ${named}`}
                    onChange={(e) => patch(i, { enabled: e.target.checked })}
                    className="accent-primary"
                  />
                  {required ? "Always on" : "Show"}
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  aria-expanded={open === s.id}
                  aria-label={`Design of ${named}`}
                  onClick={() => setOpen(open === s.id ? null : s.id)}
                >
                  <SlidersHorizontal className="mr-1 size-3.5" aria-hidden /> Design
                </Button>
                {(
                  [
                    [-1, ChevronUp, "up", i === 0],
                    [1, ChevronDown, "down", i === list.length - 1],
                  ] as const
                ).map(([d, Icon, word, end]) => (
                  <Button
                    key={word}
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label={`Move ${named} ${word}`}
                    disabled={!canWrite || end}
                    onClick={() => moveTo(i, i + d)}
                  >
                    <Icon className="size-4" />
                  </Button>
                ))}
                {custom ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label={`Duplicate ${named}`}
                    disabled={!canWrite || full}
                    onClick={() => copy(i)}
                  >
                    <Copy className="size-4" />
                  </Button>
                ) : null}
                {required ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8 text-destructive"
                    aria-label={`Delete ${named}`}
                    disabled={!canWrite}
                    onClick={() => remove(i)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              {heading ? (
                <Input
                  value={s.title}
                  placeholder={heading}
                  maxLength={160}
                  disabled={!canWrite}
                  aria-label={`${label} heading`}
                  onChange={(e) => patch(i, { title: e.target.value })}
                />
              ) : null}
              {s.type === "text" || s.type === "products" ? (
                <Input
                  value={s.title}
                  placeholder="Heading (optional)"
                  maxLength={160}
                  disabled={!canWrite}
                  aria-label={s.type === "text" ? "Custom section heading" : "Product block heading"}
                  onChange={(e) => patch(i, { title: e.target.value })}
                />
              ) : null}
              {s.type === "order" || s.type === "products" ? (
                <Input
                  value={s.subtitle}
                  placeholder={
                    s.type === "order"
                      ? "We’ll call you to confirm the order. Pay Cash on Delivery."
                      : "Line under the heading (optional)"
                  }
                  maxLength={240}
                  disabled={!canWrite}
                  aria-label={`${label} line`}
                  onChange={(e) => patch(i, { subtitle: e.target.value })}
                />
              ) : null}
              {s.type === "products" ? (
                <ProductBlockFields section={s} canWrite={canWrite} products={products} onChange={(p) => patch(i, p)} />
              ) : null}
              {s.type === "text" ? (
                <div className="space-y-2">
                  <RichTextEditor
                    id={`sec-${s.id}-body`}
                    label="Section text"
                    value={s.body_html}
                    onChange={(html) => patch(i, { body_html: html })}
                    placeholder="Text for this section"
                    disabled={!canWrite}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={s.button_label}
                      placeholder="Button text (optional)"
                      aria-label="Section button text"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { button_label: e.target.value })}
                    />
                    <Input
                      value={s.button_url}
                      placeholder="#order, /products or https://…"
                      aria-label="Section button link"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { button_url: e.target.value })}
                    />
                  </div>
                </div>
              ) : null}
              {s.type === "image" ? (
                <div className="space-y-2">
                  <PictureField
                    area="landing"
                    label="Section picture"
                    value={s.image_path}
                    disabled={!canWrite}
                    testId={`section-upload-${s.id}`}
                    onChange={(p) => patch(i, { image_path: p.path, image_w: p.width, image_h: p.height })}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={s.image_alt}
                      placeholder="Picture description (for screen readers)"
                      aria-label="Picture description"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { image_alt: e.target.value })}
                    />
                    <Input
                      value={s.button_url}
                      placeholder="Link when tapped (optional)"
                      aria-label="Picture link"
                      disabled={!canWrite}
                      onChange={(e) => patch(i, { button_url: e.target.value })}
                    />
                  </div>
                </div>
              ) : null}
              {open === s.id ? (
                <SectionLook
                  section={s}
                  canWrite={canWrite}
                  pageBg={config.theme.bg_color}
                  onChange={(p) => patch(i, p)}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3">
        <select
          className={`${fieldCls} max-w-xs`}
          disabled={!canWrite || full}
          value={adding}
          aria-label="Section to add"
          onChange={(e) => setAdding(e.target.value)}
        >
          <option value="">{full ? `Up to ${MAX} sections` : "Add a section…"}</option>
          <optgroup label="Empty sections">
            {[...missing, "text" as const, "image" as const, "products" as const].map((t) => (
              <option key={t} value={t}>
                {SECTION_LABELS[t]}
              </option>
            ))}
          </optgroup>
          <optgroup label="Ready-made sections">
            {SECTION_TEMPLATES.map((t) => (
              <option key={t.id} value={`ready:${t.id}`}>
                {t.name}
              </option>
            ))}
          </optgroup>
        </select>
        <Button type="button" variant="secondary" size="sm" disabled={!canWrite || !adding || full} onClick={add}>
          <Plus className="mr-1 size-3.5" /> Add
        </Button>
      </div>
    </div>
  );
}
