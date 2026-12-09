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
        <F label="দোকানের নাম" name="name" defaultValue={brand.name} required maxLength={60} />
        <F label="নিবন্ধিত ব্যবসার নাম" name="legalName" defaultValue={brand.legalName} maxLength={120} />
        <F label="ট্যাগলাইন" name="tagline" defaultValue={brand.tagline} maxLength={140} />
        <div className="sm:col-span-2">
          <F
            label="ওপরের চলমান লেখা (খালি রাখলে দোকানের নাম, সময় ও হট লাইন দিয়ে স্বাগত বার্তা দেখাবে)"
            name="announcement"
            defaultValue={brand.announcement}
            maxLength={400}
          />
        </div>
        <F label="সাপোর্ট ইমেইল" name="email" type="email" defaultValue={brand.contact.email} required />
        <F label="ফোন" name="phone" defaultValue={brand.contact.phone} />
        <F label="WhatsApp" name="whatsapp" defaultValue={brand.contact.whatsapp} />
        <F label="ঠিকানা" name="address" defaultValue={brand.contact.address} />
        <F label="সাপোর্টের সময়" name="hours" defaultValue={brand.contact.hours} />
        <F label="ফেসবুক পেজ" name="facebook" type="url" defaultValue={brand.social.facebook ?? ""} />
        <F label="Instagram" name="instagram" type="url" defaultValue={brand.social.instagram ?? ""} />
        <F label="YouTube" name="youtube" type="url" defaultValue={brand.social.youtube ?? ""} />
        <F label="TikTok" name="tiktok" type="url" defaultValue={brand.social.tiktok ?? ""} />
        <F label="সার্চ ইঞ্জিনের জন্য হোমপেজের শিরোনাম" name="defaultTitle" defaultValue={brand.seo.defaultTitle} />
        <F
          label="সার্চ ইঞ্জিনের জন্য হোমপেজের বিবরণ"
          name="defaultDescription"
          defaultValue={brand.seo.defaultDescription}
          maxLength={200}
        />
        <div className="flex flex-wrap gap-4 sm:col-span-2">
          {(["primary", "accent", "surface", "sale"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="color" name={k} defaultValue={brand.colors[k]} className="h-9 w-12 rounded border" />
              {{ primary: "প্রধান রং", accent: "হাইলাইট", surface: "পটভূমির রং", sale: "সেলের রং" }[k]}
            </label>
          ))}
        </div>
        {!readOnly ? <Save s={s} pending={pending} label="দোকানের তথ্য সংরক্ষণ" /> : null}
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
              <th className="py-1.5 font-normal">জোন</th>
              <th className="py-1.5 font-normal">চার্জ (৳)</th>
              <th className="py-1.5 font-normal">এর বেশি হলে ফ্রি (৳)</th>
              <th className="py-1.5 font-normal">দিন</th>
              <th className="py-1.5 font-normal">চালু</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {zones.map((z) => (
              <tr key={z.id}>
                <td className="py-2">
                  {z.name}
                  {z.is_default ? (
                    <span className="block text-xs text-muted-foreground">তালিকায় না থাকা যেকোনো এলাকার জন্য</span>
                  ) : null}
                  <input type="hidden" name="zone" value={z.id} />
                </td>
                <td>
                  <input
                    name={`fee-${z.id}`}
                    defaultValue={z.base_fee / 100}
                    inputMode="decimal"
                    className={small}
                    aria-label={`${z.name}-এর চার্জ`}
                  />
                </td>
                <td>
                  <input
                    name={`free-${z.id}`}
                    defaultValue={z.free_shipping_threshold ? z.free_shipping_threshold / 100 : ""}
                    inputMode="decimal"
                    placeholder="কখনো না"
                    className={small}
                    aria-label={`${z.name}-এ ফ্রি ডেলিভারির সীমা`}
                  />
                </td>
                <td className="whitespace-nowrap">
                  <input
                    name={`min-${z.id}`}
                    defaultValue={z.min_days}
                    className="h-8 w-12 rounded-md border border-input bg-background px-2"
                    aria-label="সর্বনিম্ন দিন"
                  />{" "}
                  থেকে{" "}
                  <input
                    name={`max-${z.id}`}
                    defaultValue={z.max_days}
                    className="h-8 w-12 rounded-md border border-input bg-background px-2"
                    aria-label="সর্বোচ্চ দিন"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    name={`active-${z.id}`}
                    defaultChecked={z.is_active}
                    disabled={z.is_default}
                    aria-label={`${z.name} চালু`}
                  />
                  {z.is_default ? <input type="hidden" name={`active-${z.id}`} value="on" /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!readOnly ? (
          <div className="mt-3">
            <Save s={s} pending={pending} label="ডেলিভারি চার্জ সংরক্ষণ" />
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}

const methodLabel = {
  cod: "ক্যাশ অন ডেলিভারি",
  sslcommerz: "কার্ড, ব্যাংক ও ওয়ালেট (SSLCommerz)",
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
                <span className="text-xs text-muted-foreground">চালু করার আগে মার্চেন্ট অ্যাকাউন্টের কী লাগবে</span>
              ) : null}
            </label>
          ))}
        </div>
        <F
          label="ভ্যাটের হার (%)"
          name="vat"
          type="number"
          step="0.01"
          min={0}
          max={25}
          defaultValue={tax.rate_bps / 100}
        />
        <label className="flex items-center gap-2 self-end pb-2">
          <input type="checkbox" name="vat_inclusive" defaultChecked={tax.inclusive} /> দামে ভ্যাট ধরা আছে
        </label>
        <F
          label="ক্যাশ অন ডেলিভারিতে সর্বোচ্চ অর্ডার (৳)"
          name="max_cod"
          type="number"
          min={0}
          defaultValue={maxCod / 100}
        />
        {!readOnly ? <Save s={s} pending={pending} label="চেকআউট সেটিংস সংরক্ষণ" /> : null}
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
          label="নতুন অর্ডারের ইমেইল যাবে"
          name="new_order"
          defaultValue={value.new_order_emails.join(", ")}
          placeholder="name@example.com"
        />
        <F label="স্টক কমের ইমেইল যাবে" name="low_stock" defaultValue={value.low_stock_emails.join(", ")} />
        <F label="দৈনিক রিপোর্ট যাবে" name="daily_report" defaultValue={value.daily_report_emails.join(", ")} />
        {!readOnly ? <Save s={s} pending={pending} label="সংরক্ষণ" /> : null}
      </fieldset>
    </form>
  );
}
