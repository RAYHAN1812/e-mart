"use client";
import { useState } from "react";
import { AnnouncementBar } from "@/components/store/announcement-bar";
import type { Brand } from "@/config/brand";
import { contrastRatio } from "@/lib/brand/theme";
import {
  BUTTON_KEYS,
  BUTTON_META,
  buttonShape,
  defaultButton,
  defaultButtonShape,
  fillTemplate,
  type ButtonKey,
  type UiSettings,
} from "@/lib/ui-settings/defaults";
import { Area, area, field, Group, SettingsForm, Switch } from "./settings-form";
import { saveLookSettings, saveMessageSettings } from "./ui-actions";

type Colors = Brand["colors"];
/** Setting, field name, label and limits (the same as in the schema). */
const SHAPE = [
  ["sizeDesktop", "shape_size_desktop", "Text size on computers (px)", 12, 24],
  ["sizeMobile", "shape_size_mobile", "Text size on phones (px)", 12, 22],
  ["height", "shape_height", "Smallest height (px)", 40, 72],
  ["padX", "shape_padX", "Space at the sides (px)", 8, 48],
  ["radius", "shape_radius", "Corner radius (px)", 0, 40],
] as const;
type Props = { ui: UiSettings; versions: string; readOnly: boolean };

function ButtonColors({
  k,
  standard,
  value,
  shape,
  onChange,
}: {
  k: ButtonKey;
  shape: UiSettings["buttons"]["shape"];
  /** The colours without a choice of staff. */
  standard: { bg: string; fg: string };
  value: { custom: boolean; bg: string; fg: string };
  onChange: (v: { custom: boolean; bg: string; fg: string }) => void;
}) {
  const meta = BUTTON_META[k];
  const bg = value.custom ? value.bg : standard.bg;
  const fg = value.custom ? value.fg : standard.fg;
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
      <div
        className="flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-semibold"
        style={{
          backgroundColor: bg,
          color: fg,
          border: `1px solid ${bg}`,
          ...buttonShape(shape),
          ...(shape ? { fontSize: shape.sizeDesktop || undefined } : {}),
        }}
      >
        {meta.sample}
      </div>
      <p className={ratio < 3 ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        Contrast {ratio.toFixed(1)}:1{" "}
        {ratio < 3 ? "(too low, pick different colours)" : ratio < 4.5 ? "(readable, more is better)" : "(good)"}
      </p>
    </div>
  );
}

/** Product button colours and the announcement bar. */
export function LookForm({ ui, versions, readOnly, colors, hotline }: Props & { colors: Colors; hotline: string }) {
  return (
    <SettingsForm action={saveLookSettings} versions={versions} label="Save buttons and top bar" readOnly={readOnly}>
      <LookFields ui={ui} colors={colors} hotline={hotline} />
    </SettingsForm>
  );
}

/** Kept apart from the form shell so "Undo changes" also puts these live-preview values back. */
function LookFields({ ui, colors, hotline }: { ui: UiSettings; colors: Colors; hotline: string }) {
  const [btn, setBtn] = useState(
    Object.fromEntries(
      BUTTON_KEYS.map((k) => {
        const p = ui.buttons[k];
        return [k, { custom: !!p, ...defaultButton(k, colors), ...p }];
      }),
    ) as Record<ButtonKey, { custom: boolean; bg: string; fg: string }>,
  );
  const [shape, setShape] = useState(ui.buttons.shape);
  const sh = shape ?? defaultButtonShape;
  const [phone, setPhone] = useState(true);
  const [t, setT] = useState(ui.ticker);
  const [text, setText] = useState(ui.ticker.text);
  const customTicker = !!(t.bg || t.color);
  const tBg = t.bg ?? colors.primary;
  const tFg = t.color ?? colors.primaryForeground;
  return (
    <>
      <Group
        title="Product button appearance"
        hint="Size and shape for all five buttons, then button and text colour for each product-page button. Pick different colours for good contrast. Changes show on product pages right after you save."
      >
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3">
          {BUTTON_KEYS.map((k) => (
            <ButtonColors
              key={k}
              k={k}
              standard={defaultButton(k, colors)}
              value={btn[k]}
              shape={shape}
              onChange={(v) => setBtn((b) => ({ ...b, [k]: v }))}
            />
          ))}
        </div>
        <div className="grid gap-3 rounded-md border p-3 sm:col-span-2 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-xs sm:col-span-3">
            <input
              type="checkbox"
              name="shape_default"
              checked={!shape}
              onChange={(e) => setShape(e.target.checked ? null : defaultButtonShape)}
            />
            Use the default size and shape
          </label>
          {SHAPE.map(([k, name, label, min, max]) => (
            <label key={k} className="grid content-start gap-1 text-sm">
              {label}
              <input
                className={field}
                type="number"
                name={name}
                min={min}
                max={max}
                required
                disabled={!shape}
                value={Number.isNaN(sh[k]) ? "" : sh[k]}
                onChange={(e) => setShape({ ...sh, [k]: e.target.valueAsNumber })}
              />
            </label>
          ))}
          <label className="grid content-start gap-1 text-sm">
            Font weight
            <select
              className={field}
              name="shape_weight"
              disabled={!shape}
              value={sh.weight}
              onChange={(e) => setShape({ ...sh, weight: Number(e.target.value) as typeof sh.weight })}
            >
              {[400, 500, 600, 700, 800].map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="grid content-start gap-1 text-sm">
          Order button text *
          <input className={field} name="orderLabel" defaultValue={ui.buttons.orderLabel} maxLength={40} required />
          <span className="text-xs text-muted-foreground">
            Also on the product cards. This button can’t be removed.
          </span>
        </label>
        <label className="grid content-start gap-1 text-sm">
          Cart button text
          <input className={field} name="cartLabel" defaultValue={ui.buttons.cartLabel} maxLength={40} />
          <span className="text-xs text-muted-foreground">Leave blank to remove the cart button.</span>
        </label>
        <label className="grid content-start gap-1 text-sm">
          WhatsApp button text
          <input className={field} name="whatsappLabel" defaultValue={ui.buttons.whatsappLabel} maxLength={40} />
          <span className="text-xs text-muted-foreground">Leave blank to remove the WhatsApp button.</span>
        </label>
        <label className="grid content-start gap-1 text-sm">
          Messenger button text
          <input className={field} name="messengerLabel" defaultValue={ui.buttons.messengerLabel} maxLength={40} />
          <span className="text-xs text-muted-foreground">Leave blank to remove the Messenger button.</span>
        </label>
        <label className="grid content-start gap-1 text-sm">
          Call button text
          <input className={field} name="callLabel" defaultValue={ui.buttons.callLabel} maxLength={40} />
          <span className="text-xs text-muted-foreground">Leave blank to remove the call button.</span>
        </label>
      </Group>

      <Group
        title="Homepage announcement (top bar)"
        hint="The welcome line at the very top of the store. Leave the text blank to show the announcements from Content instead; without those there is no bar."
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
              setT({
                ...t,
                bg: e.target.checked ? null : colors.primary,
                color: e.target.checked ? null : colors.primaryForeground,
              })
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
              onChange={(e) => setT({ ...t, bg: e.target.value, color: t.color ?? colors.primaryForeground })}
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
              onChange={(e) => setT({ ...t, color: e.target.value, bg: t.bg ?? colors.primary })}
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
        <div className="min-w-0 space-y-2 sm:col-span-2">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            Preview
            {[true, false].map((p) => (
              <button
                key={String(p)}
                type="button"
                aria-pressed={phone === p}
                onClick={() => setPhone(p)}
                className="rounded border px-2 py-1 aria-pressed:bg-secondary aria-pressed:text-foreground"
              >
                {p ? "Phone" : "Computer"}
              </button>
            ))}
            {t.hidden ? "The bar is hidden." : text.trim() ? null : "No text of its own: nothing to preview here."}
          </p>
          <div inert className="overflow-hidden rounded-md" style={phone ? { maxWidth: 390 } : undefined}>
            <AnnouncementBar
              lines={text.trim() ? [{ text }] : []}
              phone={hotline}
              ticker={{
                ...t,
                bg: tBg,
                color: tFg,
                sizeDesktop: phone ? t.sizeMobile : t.sizeDesktop,
                sizeMobile: phone ? t.sizeMobile : t.sizeDesktop,
              }}
            />
          </div>
        </div>
      </Group>
    </>
  );
}

/** What customers read while and after ordering. */
export function MessagesForm({ ui, versions, readOnly }: Props) {
  return (
    <SettingsForm action={saveMessageSettings} versions={versions} label="Save messages" readOnly={readOnly}>
      <Group
        title="Order restriction message"
        hint="Shown when the same device tries to place a second order within 24 hours. The 24-hour rule itself does not change. This is the only message that can't be blank: the standard wording returns, so the customer always learns why."
      >
        <Area label="Message" name="deviceBlocked" defaultValue={ui.texts.deviceBlocked} maxLength={300} />
      </Group>

      <Group
        title="Delivery information"
        hint="Use {min} and {max} for the delivery days of the chosen area, for example: ডেলিভারি সময়: {min}–{max} দিন."
      >
        <Switch
          name="delivery_enabled"
          defaultChecked={ui.delivery.enabled}
          label="Show the delivery time"
          hint="In the checkout summary and on landing pages that show it."
        />
        <Area label="Delivery time message" name="deliveryTime" defaultValue={ui.texts.deliveryTime} maxLength={160} />
        <p className="text-xs text-muted-foreground sm:col-span-2">
          {ui.texts.deliveryTime
            ? `Preview: ${fillTemplate(ui.texts.deliveryTime, { min: 3, max: 5 })}`
            : "Blank: no delivery time is shown."}
        </p>
      </Group>

      <Group
        title="Order confirmation messages"
        hint="The order number, phone, status and delivery days come from the order. Use {number}, {phone}, {status}, {min} and {max} where you want them. A blank message is not shown at all."
      >
        <Area label="Thank-you heading" name="thanksHeading" defaultValue={ui.texts.thanksHeading} maxLength={160} />
        <Area
          label="Confirmation message"
          name="confirmMessage"
          defaultValue={ui.texts.confirmMessage}
          maxLength={400}
        />
        <Area label="Status line" name="statusLine" defaultValue={ui.texts.statusLine} maxLength={160} />
        <Area
          label="Estimated delivery line"
          name="estimatedDelivery"
          defaultValue={ui.texts.estimatedDelivery}
          maxLength={200}
        />
      </Group>
    </SettingsForm>
  );
}
