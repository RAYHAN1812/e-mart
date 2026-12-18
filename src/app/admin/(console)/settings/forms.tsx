"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { Brand } from "@/config/brand";
import {
  saveBrandSettings,
  saveNotificationSettings,
  savePaymentSettings,
  saveZones,
  type SettingsState,
} from "./actions";

const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
function Save({ s, pending, label }: { s: SettingsState; pending: boolean; label: string }) {
  return (
    <div className="flex items-center gap-3 sm:col-span-full">
      <Button type="submit" size="sm" disabled={pending}>
        {label}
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
  );
}
const F = ({ label, ...p }: { label: string } & React.ComponentProps<"input">) => (
  <label className="grid gap-1 text-sm">
    {label}
    <input className={field} {...p} />
  </label>
);

export function BrandForm({ brand, readOnly }: { brand: Brand; readOnly: boolean }) {
  const [s, action, pending] = useActionState(saveBrandSettings, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <fieldset disabled={readOnly} className="contents">
        <F label="Store name" name="name" defaultValue={brand.name} required maxLength={60} />
        <F label="Registered business name" name="legalName" defaultValue={brand.legalName} maxLength={120} />
        <F label="Tagline" name="tagline" defaultValue={brand.tagline} maxLength={140} />
        <div className="sm:col-span-2">
          <F
            label="Scrolling top bar text (leave blank for a welcome message with the shop name, hours and hotline)"
            name="announcement"
            defaultValue={brand.announcement}
            maxLength={400}
          />
        </div>
        <div className="sm:col-span-2">
          <F label="Footer text (under the logo)" name="about" defaultValue={brand.about} maxLength={300} />
        </div>
        <div className="sm:col-span-2">
          <F
            label="Categories to leave out of the footer (web addresses after /c/, separated by commas)"
            name="footerHiddenCategories"
            defaultValue={brand.footerHiddenCategories.join(", ")}
            placeholder="health-personal-care"
          />
        </div>
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="customerMemory"
            defaultChecked={brand.customerMemory}
            className="mt-1 size-4 accent-primary"
          />
          <span>
            <span className="font-medium">Smart Customer Memory</span>
            <span className="block text-muted-foreground">
              Signed-in customers get their saved name, phone and address at checkout and a Reorder button on past
              orders. Nothing is ever ordered automatically.
            </span>
          </span>
        </label>
        <F label="Support email" name="email" type="email" defaultValue={brand.contact.email} required />
        <F label="Phone" name="phone" defaultValue={brand.contact.phone} />
        <F
          label="WhatsApp number (product page WhatsApp button)"
          name="whatsapp"
          defaultValue={brand.contact.whatsapp}
          placeholder="01XXXXXXXXX"
        />
        <F label="Address" name="address" defaultValue={brand.contact.address} />
        <F label="Support hours" name="hours" defaultValue={brand.contact.hours} />
        <F label="Facebook page" name="facebook" type="url" defaultValue={brand.social.facebook ?? ""} />
        <F label="Instagram" name="instagram" type="url" defaultValue={brand.social.instagram ?? ""} />
        <F label="YouTube" name="youtube" type="url" defaultValue={brand.social.youtube ?? ""} />
        <F
          label="Messenger chat link (product page Messenger button)"
          name="messenger"
          type="url"
          defaultValue={brand.social.messenger ?? ""}
          placeholder="https://m.me/yourpage"
        />
        <F label="TikTok" name="tiktok" type="url" defaultValue={brand.social.tiktok ?? ""} />
        <F label="Homepage title for search engines" name="defaultTitle" defaultValue={brand.seo.defaultTitle} />
        <F
          label="Homepage description for search engines"
          name="defaultDescription"
          defaultValue={brand.seo.defaultDescription}
          maxLength={200}
        />
        <div className="flex flex-wrap gap-4 sm:col-span-2">
          {(["primary", "accent", "surface", "sale"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="color" name={k} defaultValue={brand.colors[k]} className="h-9 w-12 rounded border" />
              {{ primary: "Main colour", accent: "Highlight", surface: "Background tint", sale: "Sale price" }[k]}
            </label>
          ))}
        </div>
        {!readOnly ? <Save s={s} pending={pending} label="Save store details" /> : null}
      </fieldset>
    </form>
  );
}

type Zone = {
  id: string;
  name: string;
  base_fee: number;
  free_shipping_threshold: number | null;
  min_days: number;
  max_days: number;
  is_default: boolean;
  is_active: boolean;
};

export function ZonesForm({ zones, readOnly }: { zones: Zone[]; readOnly: boolean }) {
  const [s, action, pending] = useActionState(saveZones, {});
  const small = "h-8 w-24 rounded-md border border-input bg-background px-2 text-sm";
  return (
    <form action={action} className="space-y-3">
      <fieldset disabled={readOnly} className="-mx-1 min-w-0 overflow-x-auto px-1">
        <table className="w-full min-w-[34rem] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1.5 font-normal">Zone</th>
              <th className="py-1.5 font-normal">Charge (৳)</th>
              <th className="py-1.5 font-normal">Free over (৳)</th>
              <th className="py-1.5 font-normal">Days</th>
              <th className="py-1.5 font-normal">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {zones.map((z) => (
              <tr key={z.id}>
                <td className="py-2">
                  {z.name}
                  {z.is_default ? (
                    <span className="block text-xs text-muted-foreground">Used for any area not listed</span>
                  ) : null}
                  <input type="hidden" name="zone" value={z.id} />
                </td>
                <td>
                  <input
                    name={`fee-${z.id}`}
                    defaultValue={z.base_fee / 100}
                    inputMode="decimal"
                    className={small}
                    aria-label={`Charge for ${z.name}`}
                  />
                </td>
                <td>
                  <input
                    name={`free-${z.id}`}
                    defaultValue={z.free_shipping_threshold ? z.free_shipping_threshold / 100 : ""}
                    inputMode="decimal"
                    placeholder="Never"
                    className={small}
                    aria-label={`Free delivery threshold for ${z.name}`}
                  />
                </td>
                <td className="whitespace-nowrap">
                  <input
                    name={`min-${z.id}`}
                    defaultValue={z.min_days}
                    className="h-8 w-12 rounded-md border border-input bg-background px-2"
                    aria-label="Fastest days"
                  />{" "}
                  From{" "}
                  <input
                    name={`max-${z.id}`}
                    defaultValue={z.max_days}
                    className="h-8 w-12 rounded-md border border-input bg-background px-2"
                    aria-label="Slowest days"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    name={`active-${z.id}`}
                    defaultChecked={z.is_active}
                    disabled={z.is_default}
                    aria-label={`${z.name} active`}
                  />
                  {z.is_default ? <input type="hidden" name={`active-${z.id}`} value="on" /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!readOnly ? (
          <div className="mt-3">
            <Save s={s} pending={pending} label="Save delivery charges" />
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}

const methodLabel = {
  cod: "Cash on delivery",
  sslcommerz: "Cards, banking and wallets (SSLCommerz)",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
} as const;

export function PaymentsForm({
  methods,
  ready,
  tax,
  maxCod,
  readOnly,
}: {
  methods: Record<string, boolean>;
  ready: Record<keyof typeof methodLabel, boolean>;
  tax: { rate_bps: number; inclusive: boolean };
  maxCod: number;
  readOnly: boolean;
}) {
  const [s, action, pending] = useActionState(savePaymentSettings, {});
  return (
    <form action={action} className="grid gap-4 text-sm sm:grid-cols-2">
      <fieldset disabled={readOnly} className="contents">
        <div className="space-y-2 sm:col-span-2">
          {(Object.keys(methodLabel) as (keyof typeof methodLabel)[]).map((m) => (
            <label key={m} className="flex items-center gap-2">
              <input type="checkbox" name={m} defaultChecked={!!methods[m] && ready[m]} disabled={!ready[m]} />
              {methodLabel[m]}
              {!ready[m] ? (
                <span className="text-xs text-muted-foreground">
                  Needs merchant credentials before it can be turned on
                </span>
              ) : null}
            </label>
          ))}
        </div>
        <F
          label="VAT rate (%)"
          name="vat"
          type="number"
          step="0.01"
          min={0}
          max={25}
          defaultValue={tax.rate_bps / 100}
        />
        <label className="flex items-center gap-2 self-end pb-2">
          <input type="checkbox" name="vat_inclusive" defaultChecked={tax.inclusive} /> Prices already include VAT
        </label>
        <F
          label="Largest cash on delivery order (৳)"
          name="max_cod"
          type="number"
          min={0}
          defaultValue={maxCod / 100}
        />
        {!readOnly ? <Save s={s} pending={pending} label="Save checkout settings" /> : null}
      </fieldset>
    </form>
  );
}

export function NotificationsForm({
  value,
  readOnly,
}: {
  value: { new_order_emails: string[]; low_stock_emails: string[]; daily_report_emails: string[] };
  readOnly: boolean;
}) {
  const [s, action, pending] = useActionState(saveNotificationSettings, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <fieldset disabled={readOnly} className="contents">
        <F
          label="New order emails go to"
          name="new_order"
          defaultValue={value.new_order_emails.join(", ")}
          placeholder="name@example.com"
        />
        <F label="Low stock emails go to" name="low_stock" defaultValue={value.low_stock_emails.join(", ")} />
        <F label="Daily report goes to" name="daily_report" defaultValue={value.daily_report_emails.join(", ")} />
        {!readOnly ? <Save s={s} pending={pending} label="Save" /> : null}
      </fieldset>
    </form>
  );
}
