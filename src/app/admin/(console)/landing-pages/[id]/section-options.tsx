"use client";
import { PictureField } from "@/components/admin/picture-field";
import { Trash2, X } from "lucide-react";
import type { ReactNode } from "react";
import { RichTextEditor } from "@/components/landing/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRODUCT_SOURCES, type LayoutSection, type ProductSource, type SectionStyle } from "@/lib/landing/config";
import { SECTION_LABELS } from "@/lib/landing/layout";
import { contrastRatio } from "@/lib/landing/section-style";
import { PARTS_OF, TEXT_PARTS, type TextPart } from "@/lib/landing/typography";
import { DeviceLookFields } from "./device-look";
import { ColorInput, fieldCls } from "./form-bits";
import { TextStyle, withStyle } from "./landing-typography";
import type { PreviewProduct } from "./live-preview";

const SOURCE_LABEL: Record<ProductSource, string> = {
  featured: "Featured products",
  best: "Best sellers (real sales)",
  newest: "New arrivals",
  related: "Related to this product",
  sale: "On sale now",
  picked: "Products I choose",
};
const HEADING_LABEL: Partial<Record<LayoutSection["type"], string>> = {
  text: "Custom section heading",
  products: "Product block heading",
  specs: "Specifications heading",
};
const HAS_CARDS = new Set<LayoutSection["type"]>([
  "trust",
  "features",
  "showcase",
  "reviews",
  "products",
  "box",
  "steps",
  "cards",
]);

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  disabled: boolean;
}) {
  return (
    <label className="grid gap-1 text-xs">
      {label}
      <select className={fieldCls} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A colour that can be left on automatic. */
export function OptionalColor({
  id,
  label,
  value,
  onChange,
  disabled,
  start,
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  disabled: boolean;
  /** Colour the picker starts from when it is switched on. */
  start: string;
}) {
  return (
    <div className="space-y-1">
      <label className="inline-flex items-center gap-1.5 text-xs">
        <input
          type="checkbox"
          className="accent-primary"
          checked={value !== null}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked ? start : null)}
        />
        {label}
      </label>
      {value !== null ? (
        <ColorInput id={id} label={label} value={value} onChange={onChange} disabled={disabled} />
      ) : null}
    </div>
  );
}

/** Heading, subtitle, description and button of one section, each with its own size, colour and style. */
export function SectionTexts({
  section: s,
  onChange,
  canWrite,
}: {
  section: LayoutSection;
  onChange: (p: Partial<LayoutSection>) => void;
  canWrite: boolean;
}) {
  const off = !canWrite;
  const label = SECTION_LABELS[s.type];
  /** Style of one part, named after the section so a phone reader can tell them apart. */
  const style = (part: TextPart) => (
    <TextStyle
      key={part}
      id={`${s.id}-${part}`}
      label={TEXT_PARTS[part]}
      value={s.text_styles[part]}
      canWrite={canWrite}
      noAlign={part === "button"}
      onChange={(st) => onChange({ text_styles: withStyle(s.text_styles, part, st) })}
    />
  );
  const richHeading = s.type === "features" || s.type === "showcase";
  const parts = PARTS_OF[s.type];
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">A box left empty shows nothing on the page.</p>
      {richHeading ? null : (
        <label className="grid gap-1 text-xs font-medium">
          Heading
          <Input
            value={s.title}
            maxLength={160}
            disabled={off}
            aria-label={HEADING_LABEL[s.type] ?? `${label} heading`}
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </label>
      )}
      {style("title")}
      <label className="grid gap-1 text-xs font-medium">
        Subtitle
        <Input
          value={s.subtitle}
          maxLength={240}
          disabled={off}
          aria-label={`${label} subtitle`}
          onChange={(e) => onChange({ subtitle: e.target.value })}
        />
      </label>
      {style("subtitle")}
      <RichField
        id={`sec-${s.id}-body`}
        title="Description"
        label={s.type === "text" ? "Section text" : `${label} description text`}
        value={s.body_html}
        canWrite={canWrite}
        onChange={(body_html) => onChange({ body_html })}
      />
      {style("body")}
      {parts.includes("item") ? style("item") : null}
      {parts.includes("item_text") ? style("item_text") : null}
      {parts.includes("button") ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-medium">
              Button text
              <Input
                value={s.button_label}
                maxLength={60}
                aria-label="Section button text"
                disabled={off}
                onChange={(e) => onChange({ button_label: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              {s.type === "image" ? "Link of the picture and button" : "Button link"}
              <Input
                value={s.button_url}
                placeholder="#order, /products or https://…"
                aria-label={s.type === "image" ? "Picture link" : "Section button link"}
                disabled={off}
                onChange={(e) => onChange({ button_url: e.target.value })}
              />
            </label>
          </div>
          <OptionalColor
            id={`${s.id}-button-bg`}
            label="Own button colour"
            value={s.style.button_bg}
            start="#006B43"
            disabled={off}
            onChange={(button_bg) => onChange({ style: { ...s.style, button_bg } })}
          />
          {style("button")}
        </>
      ) : null}
    </div>
  );
}

/** A formatted text with its Delete button on top, next to its name. */
export function RichField({
  title,
  onChange,
  canWrite,
  children,
  ...editor
}: Omit<React.ComponentProps<typeof RichTextEditor>, "disabled"> & {
  title: ReactNode;
  canWrite: boolean;
  /** More controls for the same text, under its name. */
  children?: ReactNode;
}) {
  return (
    <div className="space-y-1.5" role="group" aria-label={editor.label}>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium">{title}</span>
        {editor.value ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-destructive"
            aria-label={`Delete ${editor.label.toLowerCase()}`}
            disabled={!canWrite}
            onClick={() => window.confirm("Delete this text? The page will show nothing in its place.") && onChange("")}
          >
            <Trash2 className="mr-1 size-3.5" aria-hidden /> Delete
          </Button>
        ) : (
          <span className="text-[11px] text-muted-foreground">Empty: not shown</span>
        )}
      </div>
      {children}
      <RichTextEditor {...editor} onChange={onChange} disabled={!canWrite} />
    </div>
  );
}

/** Background, spacing, width, columns, screens and schedule of one section. */
export function SectionLook({
  section: s,
  onChange,
  canWrite,
  pageBg,
  isHero = false,
}: {
  section: LayoutSection;
  onChange: (p: Partial<LayoutSection>) => void;
  canWrite: boolean;
  pageBg: string;
  /** The hero has no schedule and shows on every screen. */
  isHero?: boolean;
}) {
  const always = isHero || s.type === "order";
  const st = s.style;
  const off = !canWrite;
  const set = (p: Partial<SectionStyle>) => onChange({ style: { ...st, ...p } });
  const hex = (c: string | null) => c !== null && /^#[0-9a-fA-F]{6}$/.test(c);
  const back = st.bg_color ?? pageBg;
  const lowContrast = hex(st.text_color) && hex(back) && !st.bg_image_path && contrastRatio(st.text_color!, back) < 4.5;
  const cols = (key: "cols_mobile" | "cols_tablet" | "cols_desktop", label: string, max: number) => (
    <Choice
      label={label}
      value={String(st[key] ?? "")}
      options={[["", "Automatic"], ...Array.from({ length: max }, (_, i) => [`${i + 1}`, `${i + 1}`] as const)]}
      onChange={(v) => set({ [key]: v ? Number(v) : null })}
      disabled={off}
    />
  );
  return (
    <div className="space-y-4 border-t pt-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <OptionalColor
          id={`${s.id}-bg`}
          label="Own background colour"
          value={st.bg_color}
          start="#E8F5EE"
          disabled={off}
          onChange={(bg_color) => set({ bg_color })}
        />
        <OptionalColor
          id={`${s.id}-ink`}
          label="Own text colour"
          value={st.text_color}
          start="#112018"
          disabled={off}
          onChange={(text_color) => set({ text_color })}
        />
      </div>
      {lowContrast ? (
        <p role="status" className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
          This text is hard to read on this background. Pick a darker or lighter colour.
        </p>
      ) : null}
      <PictureField
        area="landing"
        label="Background picture"
        value={st.bg_image_path}
        disabled={!canWrite}
        onChange={(i) => set({ bg_image_path: i.path })}
      />
      {st.bg_image_path ? (
        <label className="grid gap-1 text-xs">
          Colour over the picture: {st.bg_overlay}% (more makes text easier to read)
          <input
            type="range"
            min={0}
            max={95}
            step={5}
            value={st.bg_overlay}
            disabled={off}
            onChange={(e) => set({ bg_overlay: Number(e.target.value) })}
          />
        </label>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        {st.bg_color || st.bg_image_path ? (
          <Choice
            label="Background area"
            value={st.full_bleed ? "full" : "box"}
            options={[
              ["full", "Edge to edge"],
              ["box", "Rounded box"],
            ]}
            onChange={(v) => set({ full_bleed: v === "full" })}
            disabled={off}
          />
        ) : null}
        <Choice
          label="Space above and below"
          value={st.padding}
          options={[
            ["auto", "Automatic"],
            ["none", "None"],
            ["small", "Small"],
            ["medium", "Medium"],
            ["large", "Large"],
          ]}
          onChange={(padding) => set({ padding })}
          disabled={off}
        />
        <Choice
          label="Content width"
          value={st.width}
          options={[
            ["auto", "Same as page"],
            ["narrow", "Narrow"],
            ["normal", "Normal"],
            ["wide", "Wide"],
          ]}
          onChange={(width) => set({ width })}
          disabled={off}
        />
        <Choice
          label="Text position"
          value={st.align}
          options={[
            ["auto", "Automatic"],
            ["left", "Left"],
            ["center", "Centre"],
            ["right", "Right"],
          ]}
          onChange={(align) => set({ align })}
          disabled={off}
        />
        {always ? null : (
          <Choice
            label="Which screens"
            value={st.show_on}
            options={[
              ["all", "All screens"],
              ["mobile", "Phones only"],
              ["desktop", "Larger screens only"],
            ]}
            onChange={(show_on) => set({ show_on })}
            disabled={off}
          />
        )}
      </div>
      {HAS_CARDS.has(s.type) || (s.type === "specs" && s.variant === "cards") ? (
        <div className="grid grid-cols-3 gap-3">
          {cols("cols_mobile", "Per row, phone", 2)}
          {cols("cols_tablet", "Per row, tablet", 4)}
          {cols("cols_desktop", "Per row, computer", 6)}
        </div>
      ) : null}
      <DeviceLookFields
        section={s}
        name={isHero ? "Hero" : SECTION_LABELS[s.type]}
        canWrite={canWrite}
        isHero={isHero}
        onChange={onChange}
      />
      {always ? null : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs">
            Show from (Dhaka time, optional)
            <input
              type="datetime-local"
              className={fieldCls}
              value={s.starts_at}
              disabled={off}
              onChange={(e) => onChange({ starts_at: e.target.value })}
            />
          </label>
          <label className="grid gap-1 text-xs">
            Hide after (Dhaka time, optional)
            <input
              type="datetime-local"
              className={fieldCls}
              value={s.ends_at}
              disabled={off}
              onChange={(e) => onChange({ ends_at: e.target.value })}
            />
          </label>
        </div>
      )}
    </div>
  );
}

/** What a product block shows. Lists come from the shop itself, so nothing here can be made up. */
export function ProductBlockFields({
  section: s,
  onChange,
  canWrite,
  products,
}: {
  section: LayoutSection;
  onChange: (p: Partial<LayoutSection>) => void;
  canWrite: boolean;
  products: PreviewProduct[];
}) {
  const off = !canWrite;
  const names = new Map(products.map((p) => [p.id, p.name]));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Choice
          label="Which products"
          value={s.product_source}
          options={PRODUCT_SOURCES.map((v) => [v, SOURCE_LABEL[v]] as const)}
          onChange={(product_source) => onChange({ product_source })}
          disabled={off}
        />
        <label className="grid gap-1 text-xs">
          How many (1 to 12)
          <Input
            type="number"
            min={1}
            max={12}
            value={s.product_limit}
            disabled={off}
            onChange={(e) => onChange({ product_limit: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })}
          />
        </label>
      </div>
      {s.product_source === "picked" ? (
        <div className="space-y-2">
          <select
            className={fieldCls}
            value=""
            aria-label="Add a product to this block"
            disabled={off || s.product_ids.length >= 12}
            onChange={(e) => e.target.value && onChange({ product_ids: [...s.product_ids, e.target.value] })}
          >
            <option value="">Add a product…</option>
            {products
              .filter((p) => !s.product_ids.includes(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
          <ul className="flex flex-wrap gap-1.5">
            {s.product_ids.map((id) => (
              <li
                key={id}
                className="inline-flex items-center gap-1 rounded-full border bg-background py-1 pr-1 pl-3 text-xs"
              >
                {names.get(id) ?? "Product no longer active"}
                <button
                  type="button"
                  className="grid size-6 place-items-center rounded-full hover:bg-secondary"
                  aria-label={`Remove ${names.get(id) ?? "product"}`}
                  disabled={off}
                  onClick={() => onChange({ product_ids: s.product_ids.filter((x) => x !== id) })}
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-[11px] text-muted-foreground">
        Sold-out products are left out. When nothing matches, the section stays hidden.
      </p>
    </div>
  );
}
