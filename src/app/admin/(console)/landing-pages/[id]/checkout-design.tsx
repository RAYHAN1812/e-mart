"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_CHECKOUT,
  type CheckoutDevice,
  type CheckoutField,
  type LandingCheckout,
  type LandingTheme,
} from "@/lib/landing/config";
import { contrastRatio } from "@/lib/landing/section-style";
import { BENGALI_FONTS, ENGLISH_FONTS } from "@/lib/typography/catalog";
import { DeviceTabs, type Device } from "./device-look";
import { areaCls, fieldCls } from "./form-bits";
import { NumberBox } from "./number-box";
import { Choice, OptionalColor } from "./section-options";

const FIELD_NAME: Record<CheckoutField, string> = {
  name: "Name",
  phone: "Phone number",
  email: "Email",
  address: "Address",
  area: "Delivery area",
  note: "Delivery note",
};

/** Wording, fields and look of the order form. Prices, checks and the way an order is placed are not touched here. */
export function CheckoutDesign({
  value: c,
  theme,
  canWrite,
  onChange,
}: {
  value: LandingCheckout;
  theme: LandingTheme;
  canWrite: boolean;
  onChange: (p: Partial<LandingCheckout>) => void;
}) {
  const off = !canWrite;
  const [device, setDevice] = useState<Device>("mobile");
  type TextKey = { [K in keyof LandingCheckout]: LandingCheckout[K] extends string ? K : never }[keyof LandingCheckout];
  const text = (key: Exclude<TextKey, "desktop_layout">, label: string, max: number, required = false) => (
    <label className="grid content-start gap-1 text-xs font-medium">
      {label}
      <Input
        value={c[key]}
        maxLength={max}
        required={required}
        disabled={off}
        onChange={(e) => onChange({ [key]: e.target.value })}
      />
    </label>
  );
  const long = (key: "description" | "instructions", label: string) => (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <textarea
        className={`${areaCls} min-h-16`}
        value={c[key]}
        maxLength={400}
        disabled={off}
        onChange={(e) => onChange({ [key]: e.target.value })}
      />
    </label>
  );
  type ColorKey = "form_bg" | "text_color" | "input_bg" | "input_text" | "input_border" | "button_bg" | "button_color";
  const color = (key: ColorKey, label: string, start: string) => (
    <OptionalColor
      id={`co-${key}`}
      label={label}
      value={c[key]}
      start={start}
      disabled={off}
      onChange={(v) => onChange({ [key]: v })}
    />
  );
  const d = c[device];
  const setDeviceLook = (p: Partial<CheckoutDevice>) => onChange({ [device]: { ...d, ...p } });
  const num = (key: Exclude<keyof CheckoutDevice, "align">, label: string, min: number, max: number) => (
    <NumberBox
      key={`${device}-${key}`}
      label={label}
      value={d[key]}
      min={min}
      max={max}
      disabled={off}
      onChange={(n) => setDeviceLook({ [key]: n })}
    />
  );
  const visible = c.order.filter((f) => (f === "email" ? c.show_email : f === "note" ? c.show_note : true));
  /** Moves past fields that are switched off, so one press always changes something. */
  const move = (f: CheckoutField, dir: -1 | 1) => {
    const next = [...c.order];
    const other = visible[visible.indexOf(f) + dir]!;
    const [a, b] = [next.indexOf(f), next.indexOf(other)];
    [next[a], next[b]] = [other, f];
    onChange({ order: next });
  };
  const low = (ink: string, back: string) =>
    /^#[0-9a-f]{6}$/i.test(ink) && /^#[0-9a-f]{6}$/i.test(back) && contrastRatio(ink, back) < 4.5;
  const hard = [
    low(c.input_text ?? "#112018", c.input_bg ?? "#FFFFFF") && "the text in the boxes",
    low(c.text_color ?? "#112018", c.form_bg ?? "#FFFFFF") && "the text of the form",
    low(c.button_color ?? theme.cta_text_color, c.button_bg ?? theme.cta_bg_color) && "the button text",
  ].filter(Boolean);
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        A text left empty is not shown. Name, phone, address and delivery area are always asked for, because an order
        can’t be sent without them.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {text("heading", "Form heading", 80)}
        {text("summary_title", "Heading of the order summary", 80)}
        {text("button_text", "Text of the button that places the order", 60, true)}
        <label className="flex items-center gap-2 self-end pb-2 text-xs">
          <input
            type="checkbox"
            className="accent-primary"
            checked={c.button_total}
            disabled={off}
            onChange={(e) => onChange({ button_total: e.target.checked })}
          />
          Show the total on this button
        </label>
      </div>
      {long("description", "Text under the form heading (optional)")}
      {long("instructions", "Delivery and payment help above the button (optional)")}

      <div className="space-y-2 border-t pt-3">
        <p className="text-xs font-semibold">Fields and their order</p>
        <div className="flex flex-wrap gap-4">
          {(
            [
              ["show_email", "Ask for an email (optional for the customer)"],
              ["show_note", "Ask for a delivery note (optional for the customer)"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                className="accent-primary"
                checked={c[key]}
                disabled={off}
                onChange={(e) => onChange({ [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
        <ol className="space-y-2">
          {visible.map((f, i) => (
            <li key={f} className="flex items-end gap-2 rounded-lg border bg-background p-2.5">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                {text(`${f}_label`, `${FIELD_NAME[f]}: label`, 80)}
                {f === "area" ? null : text(`${f}_placeholder`, `${FIELD_NAME[f]}: text inside the empty box`, 120)}
              </div>
              {(
                [
                  [-1, ArrowUp, "up", i === 0],
                  [1, ArrowDown, "down", i === visible.length - 1],
                ] as const
              ).map(([dir, Icon, word, end]) => (
                <Button
                  key={word}
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-9 shrink-0"
                  aria-label={`Move ${FIELD_NAME[f]} ${word}`}
                  disabled={off || end}
                  onClick={() => move(f, dir)}
                >
                  <Icon className="size-4" />
                </Button>
              ))}
            </li>
          ))}
        </ol>
      </div>

      <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
        {color("form_bg", "Form background", "#F7FAF8")}
        {color("text_color", "Text colour of the form", "#112018")}
        {color("input_bg", "Background of the boxes", "#FFFFFF")}
        {color("input_text", "Text colour in the boxes", "#112018")}
        {color("input_border", "Border colour of the boxes", "#D5DED9")}
        {color("button_bg", "Button colour", "#FF7900")}
        {color("button_color", "Button text colour", "#1A1A1A")}
      </div>
      {hard.length ? (
        <p role="status" className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
          Hard to read with these colours: {hard.join(", ")}.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-xs">
          Font
          <select
            className={fieldCls}
            value={c.font ?? ""}
            disabled={off}
            aria-label="Order form font"
            onChange={(e) => onChange({ font: e.target.value || null })}
          >
            <option value="">Page default</option>
            {[...BENGALI_FONTS, ...ENGLISH_FONTS].map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        {(
          [
            ["radius", "Roundness of the boxes", 32],
            ["border_width", "Border thickness", 4],
            ["button_radius", "Roundness of the button", 44],
          ] as const
        ).map(([key, label, max]) => (
          <NumberBox
            key={key}
            label={label}
            value={c[key]}
            min={0}
            max={max}
            disabled={off}
            onChange={(n) => onChange({ [key]: n })}
          />
        ))}
        <Choice
          label="Order summary on computers"
          value={c.desktop_layout}
          options={[
            ["stack", "Under the fields"],
            ["side", "Beside the fields"],
          ]}
          disabled={off}
          onChange={(desktop_layout) => onChange({ desktop_layout })}
        />
      </div>

      <fieldset className="min-w-0 space-y-3 rounded-lg border bg-background p-3">
        <legend className="px-1 text-xs font-semibold">Sizes on phones and computers</legend>
        <DeviceTabs value={device} onChange={setDevice} label="Order form: screen to design" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {num("heading_size", "Heading size", 14, 60)}
          {num("label_size", "Label size", 12, 28)}
          {num("input_size", "Text size in boxes", 16, 28)}
          {num("input_height", "Height of boxes", 44, 80)}
          {num("field_gap", "Space between fields", 4, 60)}
          {num("padding", "Space inside the form", 0, 60)}
          {num("button_size", "Button text size", 14, 32)}
          {num("button_height", "Button height", 44, 88)}
          <Choice
            label="Text position"
            value={d.align ?? ""}
            options={[
              ["", "Automatic"],
              ["left", "Left"],
              ["center", "Centre"],
              ["right", "Right"],
            ]}
            disabled={off}
            onChange={(v) => setDeviceLook({ align: v || null })}
          />
        </div>
      </fieldset>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={off}
        onClick={() =>
          window.confirm("Put the whole order form back to its standard texts and look?") &&
          onChange(structuredClone(DEFAULT_CHECKOUT))
        }
      >
        Back to the standard order form
      </Button>
    </div>
  );
}
