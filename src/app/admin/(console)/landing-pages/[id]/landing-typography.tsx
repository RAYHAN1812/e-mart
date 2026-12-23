"use client";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { TYPO_WEIGHTS, type ElementStyle } from "@/lib/landing/config";
import { TYPO_ELEMENTS } from "@/lib/landing/typography";
import { BENGALI_FONTS, ENGLISH_FONTS } from "@/lib/typography/catalog";
import { ColorInput, fieldCls } from "./form-bits";

const NONE: ElementStyle["desktop"] = { size: null, weight: null, align: null, line_height: null };
const blank = (): ElementStyle => ({ font: null, color: null, desktop: { ...NONE }, mobile: { ...NONE } });

const isEmpty = (s: ElementStyle) =>
  !s.font &&
  !s.color &&
  [s.desktop, s.mobile].every((d) => d.size == null && d.weight == null && !d.align && d.line_height == null);

const num = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));

/**
 * Font, colour, and separate phone and computer sizes, weight, line height and alignment of one text. `value` is
 * undefined while nothing was changed, and `onChange` gets undefined when the last change is taken away.
 */
export function TextStyleFields({
  id,
  label,
  value,
  onChange,
  canWrite,
  noAlign = false,
}: {
  id: string;
  label: string;
  value: ElementStyle | undefined;
  onChange: (next: ElementStyle | undefined) => void;
  canWrite: boolean;
  /** For texts as wide as their own words, such as buttons: alignment would change nothing. */
  noAlign?: boolean;
}) {
  const st = value ?? blank();
  const set = (patch: (s: ElementStyle) => ElementStyle) => {
    const next = patch(st);
    onChange(isEmpty(next) ? undefined : next);
  };
  return (
    <div className="space-y-3 border-t p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${id}-font`} className="text-xs font-medium">
            Font
          </Label>
          <select
            id={`${id}-font`}
            className={fieldCls}
            disabled={!canWrite}
            value={st.font ?? ""}
            onChange={(e) => set((s) => ({ ...s, font: e.target.value || null }))}
          >
            <option value="">Page default</option>
            <optgroup label="Bangla and English">
              {BENGALI_FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="English only">
              {ENGLISH_FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        <div className="space-y-1">
          <ColorInput
            id={`${id}-color`}
            label="Text colour"
            value={st.color ?? ""}
            disabled={!canWrite}
            onChange={(hex) => set((s) => ({ ...s, color: /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : null }))}
            hint={st.color ? undefined : "Empty keeps the page colour."}
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["mobile", "desktop"] as const).map((dev) => (
          <fieldset key={dev} className="space-y-2 rounded-md border p-2.5">
            <legend className="px-1 text-xs font-semibold">
              {dev === "mobile" ? "Mobile (phones)" : "Desktop (tablet and larger)"}
            </legend>
            <label className="grid gap-1 text-xs">
              Size (px, 10 to 96)
              <input
                type="number"
                min={10}
                max={96}
                className={fieldCls}
                disabled={!canWrite}
                aria-label={`${label} ${dev} size`}
                value={st[dev].size ?? ""}
                placeholder="Default"
                onChange={(e) => set((s) => ({ ...s, [dev]: { ...s[dev], size: num(e.target.value) } }))}
              />
            </label>
            <label className="grid gap-1 text-xs">
              Weight
              <select
                className={fieldCls}
                disabled={!canWrite}
                aria-label={`${label} ${dev} weight`}
                value={st[dev].weight ?? ""}
                onChange={(e) => set((s) => ({ ...s, [dev]: { ...s[dev], weight: num(e.target.value) } }))}
              >
                <option value="">Default</option>
                {TYPO_WEIGHTS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs">
              Line height (1 to 3)
              <input
                type="number"
                min={1}
                max={3}
                step={0.05}
                className={fieldCls}
                disabled={!canWrite}
                aria-label={`${label} ${dev} line height`}
                value={st[dev].line_height ?? ""}
                placeholder="Default"
                onChange={(e) =>
                  set((s) => ({
                    ...s,
                    [dev]: {
                      ...s[dev],
                      line_height: e.target.value.trim() === "" ? null : Number(e.target.value),
                    },
                  }))
                }
              />
            </label>
            {noAlign ? null : (
              <label className="grid gap-1 text-xs">
                Alignment
                <select
                  className={fieldCls}
                  disabled={!canWrite}
                  aria-label={`${label} ${dev} alignment`}
                  value={st[dev].align ?? ""}
                  onChange={(e) =>
                    set((s) => ({
                      ...s,
                      [dev]: { ...s[dev], align: (e.target.value || null) as "left" | "center" | "right" | null },
                    }))
                  }
                >
                  <option value="">Default</option>
                  <option value="left">Left</option>
                  <option value="center">Centre</option>
                  <option value="right">Right</option>
                </select>
              </label>
            )}
          </fieldset>
        ))}
      </div>
      {value ? (
        <Button type="button" variant="ghost" size="sm" disabled={!canWrite} onClick={() => onChange(undefined)}>
          <RotateCcw className="mr-1.5 size-3.5" /> Reset to page default
        </Button>
      ) : null}
    </div>
  );
}

/** The style of one text, folded away until it is needed. */
export function TextStyle(props: React.ComponentProps<typeof TextStyleFields>) {
  return (
    <details className="rounded-lg border bg-secondary/10" data-text-style={props.id}>
      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs font-medium">
        <span>{props.label}: size, colour and style</span>
        {props.value ? <span className="text-[11px] font-normal text-primary">Customised</span> : null}
      </summary>
      <TextStyleFields {...props} />
    </details>
  );
}

/** A copy of `styles` with one text's style set, or taken away. */
export function withStyle(
  styles: Record<string, ElementStyle>,
  key: string,
  st: ElementStyle | undefined,
): Record<string, ElementStyle> {
  const next = { ...styles };
  if (st) next[key] = st;
  else delete next[key];
  return next;
}

/** The style of each kind of text on the whole page. A section's own text style, set in the section, wins over these. */
export function LandingTypographyEditor({
  value,
  onChange,
  canWrite,
}: {
  value: Record<string, ElementStyle>;
  onChange: (next: Record<string, ElementStyle>) => void;
  canWrite: boolean;
}) {
  return (
    <div className="space-y-2">
      {TYPO_ELEMENTS.map(({ key, label, ...e }) => (
        <details key={key} className="rounded-lg border bg-secondary/10" data-typo={key}>
          <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
            <span>{label}</span>
            {value[key] ? <span className="text-[11px] font-normal text-primary">Customised</span> : null}
          </summary>
          <TextStyleFields
            id={`typo-${key}`}
            label={label}
            value={value[key]}
            canWrite={canWrite}
            noAlign={"noAlign" in e}
            onChange={(st) => onChange(withStyle(value, key, st))}
          />
        </details>
      ))}
    </div>
  );
}
