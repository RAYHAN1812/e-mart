"use client";
import { PictureField } from "@/components/admin/picture-field";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PRODUCT_SOURCES, type LayoutSection, type ProductSource, type SectionStyle } from "@/lib/landing/config";
import { contrastRatio } from "@/lib/landing/section-style";
import { ColorInput, fieldCls } from "./form-bits";
import type { PreviewProduct } from "./live-preview";

const SOURCE_LABEL: Record<ProductSource, string> = {
  featured: "Featured products",
  best: "Best sellers (real sales)",
  newest: "New arrivals",
  related: "Related to this product",
  sale: "On sale now",
  picked: "Products I choose",
};
const HAS_CARDS = new Set<LayoutSection["type"]>(["trust", "features", "showcase", "reviews", "products"]);

function Choice<T extends string>({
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

/** Background, spacing, width, columns, screens and schedule of one section. */
export function SectionLook({
  section: s,
  onChange,
  canWrite,
  pageBg,
}: {
  section: LayoutSection;
  onChange: (p: Partial<LayoutSection>) => void;
  canWrite: boolean;
  pageBg: string;
}) {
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
        {s.type === "order" ? null : (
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
      {HAS_CARDS.has(s.type) ? (
        <div className="grid grid-cols-3 gap-3">
          {cols("cols_mobile", "Per row, phone", 2)}
          {cols("cols_tablet", "Per row, tablet", 4)}
          {cols("cols_desktop", "Per row, computer", 6)}
        </div>
      ) : null}
      {s.type === "order" ? null : (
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
