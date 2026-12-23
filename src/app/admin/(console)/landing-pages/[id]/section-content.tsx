"use client";
import { ArrowDown, ArrowUp, Copy, Plus } from "lucide-react";
import { useState } from "react";
import { CardHead } from "@/components/admin/card-delete";
import { PictureField } from "@/components/admin/picture-field";
import { FEATURE_ICON_LABELS } from "@/components/landing/landing-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildVideoEmbedUrl,
  MAX_COMPARE_COLUMNS,
  MAX_ITEMS,
  type CompareTable,
  type FeatureIcon,
  type LayoutSection,
  type SectionItem,
  type SectionType,
  type SectionVariant,
} from "@/lib/landing/config";
import { previewProduct } from "../actions";
import { areaCls, fieldCls, makeId } from "./form-bits";
import { NumberBox } from "./number-box";
import { Choice } from "./section-options";

type Change = (p: Partial<LayoutSection>) => void;
type Props = { section: LayoutSection; canWrite: boolean; onChange: Change };

/** The layouts a kind of section can have. */
const VARIANTS: Partial<Record<SectionType, readonly (readonly [SectionVariant, string])[]>> = {
  specs: [
    ["auto", "Table"],
    ["cards", "Cards"],
  ],
  steps: [
    ["auto", "Numbers"],
    ["icons", "Icons"],
  ],
  split: [
    ["auto", "Picture left, text right"],
    ["right", "Text left, picture right"],
  ],
  image: [
    ["auto", "Page width"],
    ["full", "Edge to edge"],
  ],
};
const ITEM_WORD: Partial<Record<SectionType, string>> = {
  specs: "specification",
  box: "item",
  steps: "step",
  cards: "card",
};

/** Swaps two neighbours in a copy of the list. */
const swapped = <T,>(list: T[], i: number, d: -1 | 1) => {
  const next = [...list];
  [next[i], next[i + d]] = [next[i + d]!, next[i]!];
  return next;
};

function Move({
  name,
  first,
  last,
  disabled,
  onMove,
  onCopy,
}: {
  name: string;
  first: boolean;
  last: boolean;
  disabled: boolean;
  onMove: (d: -1 | 1) => void;
  onCopy?: () => void;
}) {
  return (
    <span className="flex gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-8"
        aria-label={`Move ${name} up`}
        disabled={disabled || first}
        onClick={() => onMove(-1)}
      >
        <ArrowUp className="size-4" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-8"
        aria-label={`Move ${name} down`}
        disabled={disabled || last}
        onClick={() => onMove(1)}
      >
        <ArrowDown className="size-4" />
      </Button>
      {onCopy ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8"
          aria-label={`Duplicate ${name}`}
          disabled={disabled}
          onClick={onCopy}
        >
          <Copy className="size-4" />
        </Button>
      ) : null}
    </span>
  );
}

function VideoLink({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const wrong = value.trim() !== "" && !buildVideoEmbedUrl(value);
  return (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <Input
        value={value}
        placeholder="https://www.youtube.com/watch?v=…"
        maxLength={500}
        disabled={disabled}
        aria-invalid={wrong}
        onChange={(e) => onChange(e.target.value)}
      />
      {wrong ? <span className="font-normal text-destructive">Use a YouTube or Facebook video link.</span> : null}
    </label>
  );
}

const blankItem = (type: SectionType): SectionItem => ({
  id: makeId("item"),
  icon: type === "cards" ? "check" : "none",
  title: "",
  text: "",
  value: "",
  unit: "",
  quantity: type === "box" ? 1 : null,
  image_path: "",
  image_alt: "",
  image_w: null,
  image_h: null,
  video_url: "",
});

/** What one section holds besides its heading, texts and button. Built-in sections have their own part of the editor. */
export function SectionContent({
  section: s,
  canWrite,
  onChange,
  productId,
  productName,
}: Props & { productId: string; productName: string }) {
  const off = !canWrite;
  const variants = VARIANTS[s.type];
  return (
    <div className="space-y-3 empty:hidden">
      {variants ? (
        <Choice
          label="Layout"
          value={s.variant}
          options={variants}
          disabled={off}
          onChange={(variant) => onChange({ variant })}
        />
      ) : null}
      {s.type === "split" || s.type === "image" ? (
        <div className="space-y-2">
          <PictureField
            area="landing"
            label="Section picture"
            value={s.image_path}
            disabled={off}
            testId={`section-upload-${s.id}`}
            onChange={(p) => onChange({ image_path: p.path, image_w: p.width, image_h: p.height })}
          />
          <Input
            value={s.image_alt}
            placeholder="Picture description (for screen readers)"
            aria-label="Picture description"
            maxLength={200}
            disabled={off}
            onChange={(e) => onChange({ image_alt: e.target.value })}
          />
        </div>
      ) : null}
      {s.type === "split" || s.type === "video" ? (
        <VideoLink
          label={s.type === "split" ? "Video instead of the picture (optional)" : "YouTube or Facebook video"}
          value={s.video_url}
          disabled={off}
          onChange={(video_url) => onChange({ video_url })}
        />
      ) : null}
      {ITEM_WORD[s.type] ? (
        <ItemsEditor section={s} canWrite={canWrite} onChange={onChange} productId={productId} />
      ) : null}
      {s.type === "compare" ? (
        <CompareEditor
          table={s.compare}
          canWrite={canWrite}
          productName={productName}
          onChange={(compare) => onChange({ compare })}
        />
      ) : null}
    </div>
  );
}

function ItemsEditor({ section: s, canWrite, onChange, productId }: Props & { productId: string }) {
  const off = !canWrite;
  const word = ITEM_WORD[s.type]!;
  const { items } = s;
  const full = items.length >= MAX_ITEMS;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (next: SectionItem[]) => onChange({ items: next.slice(0, MAX_ITEMS) });
  const patch = (i: number, p: Partial<SectionItem>) => set(items.map((x, k) => (k === i ? { ...x, ...p } : x)));

  /** Takes over what the product itself says, so nothing has to be typed twice or guessed. */
  const fromProduct = async () => {
    setNote("");
    setBusy(true);
    const p = await previewProduct(productId).catch(() => null);
    setBusy(false);
    if (!p) return setNote("Couldn’t read the product. Try again.");
    const have = new Set(items.map((i) => i.title.trim().toLowerCase()));
    const add = p.specs.filter((x) => !have.has(x.label.trim().toLowerCase()));
    if (!add.length)
      return setNote(p.specs.length ? "They are all here already." : "This product has no specifications yet.");
    set([
      ...items,
      ...add.map((x) => ({ ...blankItem("specs"), title: x.label.slice(0, 160), value: x.value.slice(0, 200) })),
    ]);
  };

  return (
    <div className="space-y-2">
      {items.map((it, i) => {
        const name = `${word} ${i + 1}`;
        const field = (key: "title" | "value" | "unit", label: string, max: number, className?: string) => (
          <label className={`grid content-start gap-1 text-xs font-medium ${className ?? ""}`}>
            {label}
            <Input
              value={it[key]}
              maxLength={max}
              disabled={off}
              aria-label={`${label}, ${name}`}
              onChange={(e) => patch(i, { [key]: e.target.value })}
            />
          </label>
        );
        return (
          <div key={it.id} data-item={it.id} className="space-y-2 rounded-lg border bg-background p-3">
            <CardHead
              name={name}
              question={`Delete this ${word}?`}
              disabled={off}
              onDelete={() => set(items.filter((x) => x.id !== it.id))}
            >
              <span className="capitalize">{name}</span>
              <Move
                name={name}
                first={i === 0}
                last={i === items.length - 1}
                disabled={off}
                onMove={(d) => set(swapped(items, i, d))}
                onCopy={
                  full
                    ? undefined
                    : () => set([...items.slice(0, i + 1), { ...it, id: makeId("item") }, ...items.slice(i + 1)])
                }
              />
            </CardHead>
            {s.type === "specs" ? (
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_90px]">
                {field("title", "Name", 160)}
                {field("value", "Value", 200)}
                {field("unit", "Unit (optional)", 30)}
              </div>
            ) : (
              <div className={s.type === "box" ? "grid gap-2 sm:grid-cols-[1fr_110px]" : undefined}>
                {field("title", s.type === "box" ? "Item name" : "Heading", 160)}
                {s.type === "box" ? (
                  <NumberBox
                    label="Quantity"
                    name={`Quantity, ${name}`}
                    value={it.quantity}
                    min={1}
                    max={999}
                    disabled={off}
                    onChange={(quantity) => patch(i, { quantity })}
                  />
                ) : null}
              </div>
            )}
            <label className="grid gap-1 text-xs font-medium">
              Icon
              <select
                className={fieldCls}
                value={it.icon}
                disabled={off}
                aria-label={`Icon, ${name}`}
                onChange={(e) => patch(i, { icon: e.target.value as FeatureIcon })}
              >
                {FEATURE_ICON_LABELS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {s.type === "specs" ? null : (
              <>
                <label className="grid gap-1 text-xs font-medium">
                  Description (optional)
                  <textarea
                    className={`${areaCls} min-h-16`}
                    value={it.text}
                    maxLength={800}
                    disabled={off}
                    aria-label={`Description, ${name}`}
                    onChange={(e) => patch(i, { text: e.target.value })}
                  />
                </label>
                <PictureField
                  area="landing"
                  label="Picture (optional)"
                  value={it.image_path}
                  disabled={off}
                  testId={`item-upload-${it.id}`}
                  onChange={(p) => patch(i, { image_path: p.path, image_w: p.width, image_h: p.height })}
                />
                {it.image_path ? (
                  <Input
                    value={it.image_alt}
                    placeholder="Picture description (for screen readers)"
                    aria-label={`Picture description, ${name}`}
                    maxLength={200}
                    disabled={off}
                    onChange={(e) => patch(i, { image_alt: e.target.value })}
                  />
                ) : null}
              </>
            )}
            {s.type === "steps" ? (
              <VideoLink
                label="Video (optional)"
                value={it.video_url}
                disabled={off}
                onChange={(video_url) => patch(i, { video_url })}
              />
            ) : null}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={off || full}
          onClick={() => set([...items, blankItem(s.type)])}
        >
          <Plus className="mr-1 size-3.5" /> Add {word}
        </Button>
        {s.type === "specs" && productId ? (
          <Button type="button" variant="outline" size="sm" disabled={off || full || busy} onClick={fromProduct}>
            {busy ? "Reading…" : "Copy from the product"}
          </Button>
        ) : null}
        {note ? (
          <span role="status" className="text-xs text-muted-foreground">
            {note}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function CompareEditor({
  table: t,
  canWrite,
  productName,
  onChange,
}: {
  table: CompareTable;
  canWrite: boolean;
  productName: string;
  onChange: (t: CompareTable) => void;
}) {
  const off = !canWrite;
  const addColumn = (label: string, highlight = false) =>
    onChange({ ...t, columns: [...t.columns, { id: makeId("col"), label, highlight }] });
  const full = t.columns.length >= MAX_COMPARE_COLUMNS;
  /** The same change to the columns and to the cells under them. */
  const cells = (change: (row: string[]) => string[]) =>
    t.rows.map((r) => ({ ...r, cells: change(t.columns.map((_, n) => r.cells[n] ?? "")) }));
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Write only facts you have checked. “yes” and “no” are drawn as ✓ and ✗.
      </p>
      <p className="text-xs font-semibold">Columns</p>
      {t.columns.map((c, i) => (
        <div key={c.id} className="space-y-2 rounded-lg border bg-background p-3">
          <CardHead
            name={`column ${i + 1}`}
            question="Delete this column and everything in it?"
            disabled={off}
            onDelete={() =>
              onChange({
                columns: t.columns.filter((x) => x.id !== c.id),
                rows: cells((row) => row.filter((_, n) => n !== i)),
              })
            }
          >
            <span>Column {i + 1}</span>
            <label className="inline-flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                className="accent-primary"
                checked={c.highlight}
                disabled={off}
                aria-label={`Highlight column ${i + 1}`}
                onChange={(e) =>
                  onChange({
                    ...t,
                    columns: t.columns.map((x, n) => (n === i ? { ...x, highlight: e.target.checked } : x)),
                  })
                }
              />
              Highlight
            </label>
            <Move
              name={`column ${i + 1}`}
              first={i === 0}
              last={i === t.columns.length - 1}
              disabled={off}
              onMove={(d) => onChange({ columns: swapped(t.columns, i, d), rows: cells((row) => swapped(row, i, d)) })}
            />
          </CardHead>
          <Input
            value={c.label}
            maxLength={80}
            disabled={off}
            aria-label={`Name of column ${i + 1}`}
            onChange={(e) =>
              onChange({ ...t, columns: t.columns.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)) })
            }
          />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {productName && !t.columns.some((c) => c.label === productName.slice(0, 80)) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={off || full}
            onClick={() => addColumn(productName.slice(0, 80), true)}
          >
            <Plus className="mr-1 size-3.5" /> Add this page’s product
          </Button>
        ) : null}
        <Button type="button" variant="secondary" size="sm" disabled={off || full} onClick={() => addColumn("")}>
          <Plus className="mr-1 size-3.5" /> Add column
        </Button>
      </div>
      <p className="text-xs font-semibold">Rows</p>
      {t.rows.map((r, i) => (
        <div key={r.id} className="space-y-2 rounded-lg border bg-background p-3">
          <CardHead
            name={`row ${i + 1}`}
            question="Delete this row?"
            disabled={off}
            onDelete={() => onChange({ ...t, rows: t.rows.filter((x) => x.id !== r.id) })}
          >
            <span>Row {i + 1}</span>
            <Move
              name={`row ${i + 1}`}
              first={i === 0}
              last={i === t.rows.length - 1}
              disabled={off}
              onMove={(d) => onChange({ ...t, rows: swapped(t.rows, i, d) })}
            />
          </CardHead>
          <Input
            value={r.label}
            maxLength={120}
            placeholder="What is compared, for example Weight"
            disabled={off}
            aria-label={`Name of row ${i + 1}`}
            onChange={(e) =>
              onChange({ ...t, rows: t.rows.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)) })
            }
          />
          <div className="grid gap-2 sm:grid-cols-2">
            {t.columns.map((c, n) => (
              <label key={c.id} className="grid gap-1 text-xs">
                <span className="truncate">{c.label || `Column ${n + 1}`}</span>
                <Input
                  value={r.cells[n] ?? ""}
                  maxLength={200}
                  disabled={off}
                  aria-label={`Row ${i + 1}, column ${n + 1}`}
                  onChange={(e) =>
                    onChange({
                      ...t,
                      rows: t.rows.map((x, k) =>
                        k === i
                          ? { ...x, cells: t.columns.map((_, m) => (m === n ? e.target.value : (x.cells[m] ?? ""))) }
                          : x,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={off || t.rows.length >= 60}
        onClick={() => onChange({ ...t, rows: [...t.rows, { id: makeId("row"), label: "", cells: [] }] })}
      >
        <Plus className="mr-1 size-3.5" /> Add row
      </Button>
    </div>
  );
}
