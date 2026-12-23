"use client";
import { useState } from "react";
import type { Brand } from "@/config/brand";
import { contrastRatio } from "@/lib/brand/theme";
import {
  BUTTON_KEYS,
  BUTTON_META,
  defaultButton,
  fillTemplate,
  type ButtonKey,
  type UiSettings,
} from "@/lib/ui-settings/defaults";
import { Area, area, field, Group, SettingsForm, Switch } from "./settings-form";
import { saveLookSettings, saveMessageSettings } from "./ui-actions";

type Colors = Brand["colors"];
type Props = { ui: UiSettings; versions: string; readOnly: boolean };

function ButtonColors({
  k,
  standard,
  value,
  onChange,
}: {
  k: ButtonKey;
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
        style={{ backgroundColor: bg, color: fg, border: `1px solid ${bg}` }}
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
export function LookForm({ ui, versions, readOnly, colors }: Props & { colors: Colors }) {
  return (
    <SettingsForm action={saveLookSettings} versions={versions} label="Save buttons and top bar" readOnly={readOnly}>
      <LookFields ui={ui} colors={colors} />
    </SettingsForm>
  );
}

/** Kept apart from the form shell so "Undo changes" also puts these live-preview values back. */
function LookFields({ ui, colors }: { ui: UiSettings; colors: Colors }) {
  const [btn, setBtn] = useState(
    Object.fromEntries(
      BUTTON_KEYS.map((k) => {
        const p = ui.buttons[k];
        return [k, { custom: !!p, ...defaultButton(k, colors), ...p }];
      }),
    ) as Record<ButtonKey, { custom: boolean; bg: string; fg: string }>,
  );
  const [t, setT] = useState(ui.ticker);
  const [text, setText] = useState(ui.ticker.text);
  const customTicker = !!(t.bg || t.color);
  const tBg = t.bg ?? colors.primary;
  const tFg = t.color ?? colors.primaryForeground;
  return (
    <>
      <Group
        title="Product button appearance"
        hint="Button and text colour for each product-page button. Pick different colours for good contrast. Changes show on product pages right after you save."
      >
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3">
          {BUTTON_KEYS.map((k) => (
            <ButtonColors
              key={k}
              k={k}
              standard={defaultButton(k, colors)}
              value={btn[k]}
              onChange={(v) => setBtn((b) => ({ ...b, [k]: v }))}
            />
          ))}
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
        <div
          className={text.trim() ? "overflow-hidden rounded-md sm:col-span-2" : "hidden"}
          style={{
            backgroundColor: tBg,
            color: tFg,
            fontWeight: t.bold ? 600 : 400,
            textAlign: t.align,
            fontSize: t.sizeMobile,
          }}
        >
          <p className={t.scroll ? "px-4 py-2 whitespace-nowrap" : "px-4 py-2"}>{text}</p>
        </div>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          {text.trim() ? "Preview (mobile size)." : "No text of its own: nothing to preview here."}
        </p>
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
