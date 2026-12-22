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

/**
 * Font, size, weight, colour and alignment for each part of the page, with separate sizes, weights and alignment
 * for phones and for larger screens. Anything left empty keeps the page's own style.
 */
export function LandingTypographyEditor({
  value,
  onChange,
  canWrite,
}: {
  value: Record<string, ElementStyle>;
  onChange: (next: Record<string, ElementStyle>) => void;
  canWrite: boolean;
}) {
  const set = (key: string, patch: (s: ElementStyle) => ElementStyle) => {
    const next = { ...value };
    const updated = patch(value[key] ?? blank());
    if (isEmpty(updated)) delete next[key];
    else next[key] = updated;
    onChange(next);
  };
  const num = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));

  return (
    <div className="space-y-2">
      {TYPO_ELEMENTS.map(({ key, label }) => {
        const st = value[key] ?? blank();
        const customised = Boolean(value[key]);
        return (
          <details key={key} className="rounded-lg border bg-secondary/10" data-typo={key}>
            <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
              <span>{label}</span>
              {customised ? <span className="text-[11px] font-normal text-primary">Customised</span> : null}
            </summary>
            <div className="space-y-3 border-t p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`typo-${key}-font`} className="text-xs font-medium">
                    Font
                  </Label>
                  <select
                    id={`typo-${key}-font`}
                    className={fieldCls}
                    disabled={!canWrite}
                    value={st.font ?? ""}
                    onChange={(e) => set(key, (s) => ({ ...s, font: e.target.value || null }))}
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
                    id={`typo-${key}-color`}
                    label="Text colour"
                    value={st.color ?? ""}
                    disabled={!canWrite}
                    onChange={(hex) =>
                      set(key, (s) => ({ ...s, color: /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : null }))
                    }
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
                        onChange={(e) => set(key, (s) => ({ ...s, [dev]: { ...s[dev], size: num(e.target.value) } }))}
                      />
                    </label>
                    <label className="grid gap-1 text-xs">
                      Weight
                      <select
                        className={fieldCls}
                        disabled={!canWrite}
                        aria-label={`${label} ${dev} weight`}
                        value={st[dev].weight ?? ""}
                        onChange={(e) => set(key, (s) => ({ ...s, [dev]: { ...s[dev], weight: num(e.target.value) } }))}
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
                          set(key, (s) => ({
                            ...s,
                            [dev]: {
                              ...s[dev],
                              line_height: e.target.value.trim() === "" ? null : Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="grid gap-1 text-xs">
                      Alignment
                      <select
                        className={fieldCls}
                        disabled={!canWrite}
                        aria-label={`${label} ${dev} alignment`}
                        value={st[dev].align ?? ""}
                        onChange={(e) =>
                          set(key, (s) => ({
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
                  </fieldset>
                ))}
              </div>
              {customised ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!canWrite}
                  onClick={() => {
                    const next = { ...value };
                    delete next[key];
                    onChange(next);
                  }}
                >
                  <RotateCcw className="mr-1.5 size-3.5" /> Reset to page default
                </Button>
              ) : null}
            </div>
          </details>
        );
      })}
    </div>
  );
}
