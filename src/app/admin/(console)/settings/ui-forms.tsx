"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { contrastRatio } from "@/lib/brand/theme";
import { BUTTON_KEYS, BUTTON_META, fillTemplate, type ButtonKey, type UiSettings } from "@/lib/ui-settings/schema";
import type { SettingsState } from "./actions";
import { saveUiSettings } from "./ui-actions";

const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const area = "min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      {hint ? <p className="text-xs text-muted-foreground sm:col-span-2">{hint}</p> : null}
      {children}
    </fieldset>
  );
}

function Text({ label, hint, ...p }: { label: string; hint?: string } & React.ComponentProps<"textarea">) {
  return (
    <label className="grid gap-1 text-sm sm:col-span-2">
      {label}
      <textarea className={area} {...p} />
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

function ButtonColors({
  k,
  value,
  onChange,
}: {
  k: ButtonKey;
  value: { custom: boolean; bg: string; fg: string };
  onChange: (v: { custom: boolean; bg: string; fg: string }) => void;
}) {
  const meta = BUTTON_META[k];
  const bg = value.custom ? value.bg : meta.bg;
  const fg = value.custom ? value.fg : meta.fg;
  const ratio = contrastRatio(bg, fg);
  return (
    <div className="grid gap-2 rounded-md border p-3">
      <p className="text-sm font-medium">{meta.label}</p>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          name={`${k}_default`}
          checked={!value.custom}
          onChange={(e) => onChange({ ...value, custom: !e.target.checked })}
        />
        Use the default colours
      </label>
      <div className="flex gap-3 text-xs">
        <label className="grid gap-1">
          Button
          <input
            type="color"
            name={`${k}_bg`}
            value={bg}
            disabled={!value.custom}
            onChange={(e) => onChange({ ...value, custom: true, bg: e.target.value })}
            className="h-9 w-16 cursor-pointer rounded border"
          />
        </label>
        <label className="grid gap-1">
          Text
          <input
            type="color"
            name={`${k}_fg`}
            value={fg}
            disabled={!value.custom}
            onChange={(e) => onChange({ ...value, custom: true, fg: e.target.value })}
            className="h-9 w-16 cursor-pointer rounded border"
          />
        </label>
      </div>
      {/* Disabled colour inputs are not submitted; keep the values for a saved custom pair. */}
      <div
        className="flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-semibold"
        style={{ backgroundColor: bg, color: fg, border: `1px solid ${bg}` }}
      >
        {meta.sample}
      </div>
      <p className={ratio < 3 ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        Contrast {ratio.toFixed(1)}:1 {ratio < 3 ? "(too low, pick different colours)" : "(good)"}
      </p>
    </div>
  );
}

export function UiSettingsForm({ ui, readOnly }: { ui: UiSettings; readOnly: boolean }) {
  const [s, action, pending] = useActionState<SettingsState, FormData>(saveUiSettings, {});
  const [btn, setBtn] = useState(
    Object.fromEntries(
      BUTTON_KEYS.map((k) => {
        const p = ui.buttons[k];
        return [k, { custom: !!p, bg: p?.bg ?? BUTTON_META[k].bg, fg: p?.fg ?? BUTTON_META[k].fg }];
      }),
    ) as Record<ButtonKey, { custom: boolean; bg: string; fg: string }>,
  );
  const [t, setT] = useState(ui.ticker);
  const [text, setText] = useState(ui.ticker.text);
  const customTicker = !!(t.bg || t.color);
  const tBg = t.bg ?? "#006B43";
  const tFg = t.color ?? "#FFFFFF";
  return (
    <form action={action} className="grid gap-4">
      <fieldset disabled={readOnly} className="contents">
        <Group
          title="Product button appearance"
          hint="Button and text colour for each product-page button. Pick different colours for good contrast. Changes show on product pages right after you save."
        >
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3">
            {BUTTON_KEYS.map((k) => (
              <ButtonColors key={k} k={k} value={btn[k]} onChange={(v) => setBtn((b) => ({ ...b, [k]: v }))} />
            ))}
          </div>
          <label className="grid gap-1 text-sm">
            Call button text
            <input className={field} name="callLabel" defaultValue={ui.buttons.callLabel} maxLength={40} />
          </label>
        </Group>

        <Group
          title="Order restriction message"
          hint="Shown when the same device tries to place a second order within 24 hours. The 24-hour rule itself does not change."
        >
          <Text label="Message" name="deviceBlocked" defaultValue={ui.texts.deviceBlocked} maxLength={300} required />
        </Group>

        <Group
          title="Delivery information"
          hint="Use {min} and {max} for the delivery days of the chosen area, for example: ডেলিভারি সময়: {min}–{max} দিন."
        >
          <Text
            label="Delivery time message"
            name="deliveryTime"
            defaultValue={ui.texts.deliveryTime}
            maxLength={160}
            required
          />
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Preview: {fillTemplate(ui.texts.deliveryTime, { min: 3, max: 5 })}
          </p>
        </Group>

        <Group
          title="Order confirmation messages"
          hint="The order number, phone, status and delivery days come from the order. Use {number}, {phone}, {status}, {min} and {max} where you want them."
        >
          <Text
            label="Thank-you heading"
            name="thanksHeading"
            defaultValue={ui.texts.thanksHeading}
            maxLength={160}
            required
          />
          <Text
            label="Confirmation message"
            name="confirmMessage"
            defaultValue={ui.texts.confirmMessage}
            maxLength={400}
            required
          />
          <Text label="Status line" name="statusLine" defaultValue={ui.texts.statusLine} maxLength={160} required />
          <Text
            label="Estimated delivery line"
            name="estimatedDelivery"
            defaultValue={ui.texts.estimatedDelivery}
            maxLength={200}
            required
          />
        </Group>

        <Group
          title="Homepage announcement (top bar)"
          hint="The welcome line at the very top of the store. Leave the text blank to keep the line from Content or the built-in welcome message."
        >
          <label className="grid gap-1 text-sm sm:col-span-2">
            Text
            <textarea
              className={area}
              name="ticker_text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={400}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="ticker_default"
              checked={!customTicker}
              onChange={(e) =>
                setT({ ...t, bg: e.target.checked ? null : "#006B43", color: e.target.checked ? null : "#FFFFFF" })
              }
            />
            Use the brand colours
          </label>
          <div className="flex gap-3 text-xs">
            <label className="grid gap-1">
              Background
              <input
                type="color"
                name="ticker_bg"
                value={tBg}
                disabled={!customTicker}
                onChange={(e) => setT({ ...t, bg: e.target.value, color: t.color ?? "#FFFFFF" })}
                className="h-9 w-16 cursor-pointer rounded border"
              />
            </label>
            <label className="grid gap-1">
              Text
              <input
                type="color"
                name="ticker_color"
                value={tFg}
                disabled={!customTicker}
                onChange={(e) => setT({ ...t, color: e.target.value, bg: t.bg ?? "#006B43" })}
                className="h-9 w-16 cursor-pointer rounded border"
              />
            </label>
          </div>
          <label className="grid gap-1 text-sm">
            Text size on desktop (px)
            <input
              className={field}
              type="number"
              name="ticker_size_desktop"
              min={11}
              max={28}
              value={t.sizeDesktop}
              onChange={(e) => setT({ ...t, sizeDesktop: Number(e.target.value) })}
            />
          </label>
          <label className="grid gap-1 text-sm">
            Text size on mobile (px)
            <input
              className={field}
              type="number"
              name="ticker_size_mobile"
              min={10}
              max={24}
              value={t.sizeMobile}
              onChange={(e) => setT({ ...t, sizeMobile: Number(e.target.value) })}
            />
          </label>
          <label className="grid gap-1 text-sm">
            Alignment (when not scrolling)
            <select
              className={field}
              name="ticker_align"
              value={t.align}
              onChange={(e) => setT({ ...t, align: e.target.value as typeof t.align })}
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Scroll time for one pass (seconds)
            <input
              className={field}
              type="number"
              name="ticker_speed"
              min={10}
              max={180}
              value={t.speed}
              onChange={(e) => setT({ ...t, speed: Number(e.target.value) })}
            />
          </label>
          <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="ticker_bold"
                checked={t.bold}
                onChange={(e) => setT({ ...t, bold: e.target.checked })}
              />{" "}
              Bold
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="ticker_scroll"
                checked={t.scroll}
                onChange={(e) => setT({ ...t, scroll: e.target.checked })}
              />{" "}
              Scroll like a ticker
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="ticker_hotline"
                checked={t.showHotline}
                onChange={(e) => setT({ ...t, showHotline: e.target.checked })}
              />{" "}
              Show the hotline number
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="ticker_hidden"
                checked={t.hidden}
                onChange={(e) => setT({ ...t, hidden: e.target.checked })}
              />{" "}
              Hide the bar
            </label>
          </div>
          <div
            className="overflow-hidden rounded-md sm:col-span-2"
            style={{
              backgroundColor: tBg,
              color: tFg,
              fontWeight: t.bold ? 600 : 400,
              textAlign: t.align,
              fontSize: t.sizeMobile,
            }}
          >
            <p className={t.scroll ? "px-4 py-2 whitespace-nowrap" : "px-4 py-2"}>
              {text || "Sadid Mart Online Shop-এ আপনাকে স্বাগতম। বাংলাদেশের বিশ্বস্ত অনলাইন শপ।"}
            </p>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">Preview (mobile size).</p>
        </Group>

        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" disabled={pending}>
            Save storefront settings
          </Button>
          {s.error ? (
            <span role="alert" className="text-sm text-destructive">
              {s.error}
            </span>
          ) : s.ok ? (
            <span role="status" className="text-sm text-success">
              {s.ok}
            </span>
          ) : null}
        </div>
      </fieldset>
    </form>
  );
}
