"use client";
import type { Brand } from "@/config/brand";
import {
  saveCustomerMemory,
  saveGeneralSettings,
  savePaymentSettings,
  saveSeoSettings,
  saveStoreStatus,
  saveThemeSettings,
  saveZones,
} from "./actions";
import { Area, F, Group, ImageField, SettingsForm, Switch } from "./settings-form";
import { defaultPauseMessage, type StoreStatus } from "@/lib/store-status/status";

const FREE = { label: "Free", value: null };

type BrandProps = { brand: Brand; versions: string; readOnly: boolean };

export function GeneralForm({ brand, versions, readOnly }: BrandProps) {
  return (
    <SettingsForm action={saveGeneralSettings} versions={versions} label="Save store details" readOnly={readOnly}>
      <Group title="Store">
        <F label="Store name" name="name" defaultValue={brand.name} required maxLength={60} />
        <F label="Registered business name" name="legalName" defaultValue={brand.legalName} maxLength={120} />
        <F label="Tagline" name="tagline" defaultValue={brand.tagline} maxLength={140} wide />
      </Group>
      <Group title="Logo and icon" hint="JPG, PNG, WebP or AVIF. A new picture is used after you save.">
        <ImageField
          name="wordmarkUrl"
          label="Full logo"
          value={brand.logo.wordmarkUrl}
          shapes={[FREE, { label: "Logo 4:1", value: 4 }]}
          hint="Replaces the picture and store name in the header and footer. Best at 480 x 120 pixels."
        />
        <ImageField
          name="markUrl"
          label="Logo picture"
          value={brand.logo.markUrl}
          fallback="/brand/sadid-mart-mark.png"
          hint="The small picture beside the store name. Used when there is no full logo."
        />
        <ImageField
          name="iconUrl"
          label="Browser tab icon"
          value={brand.logo.iconUrl}
          fallback="/icon.png"
          shapes={[FREE, { label: "Square", value: 1 }]}
          hint="Square, at least 180 x 180 pixels."
        />
      </Group>
      <Group title="Contact" hint="Shown in the footer, on product pages and on invoices.">
        <F label="Phone" name="phone" type="tel" defaultValue={brand.contact.phone} maxLength={30} />
        <F
          label="WhatsApp number"
          name="whatsapp"
          type="tel"
          defaultValue={brand.contact.whatsapp}
          placeholder="01XXXXXXXXX"
          maxLength={30}
          hint="The WhatsApp button on product pages."
        />
        <F label="Support email" name="email" type="email" defaultValue={brand.contact.email} maxLength={120} />
        <F label="Business hours" name="hours" defaultValue={brand.contact.hours} maxLength={120} />
        <F label="Address" name="address" defaultValue={brand.contact.address} maxLength={200} wide />
      </Group>
      <Group title="Social pages" hint="Full links starting with https://. Leave a box empty to hide that link.">
        <F
          label="Messenger chat link"
          name="messenger"
          type="url"
          defaultValue={brand.social.messenger ?? ""}
          placeholder="https://m.me/yourpage"
          hint="The Messenger button on product pages."
        />
        <F label="Facebook page" name="facebook" type="url" defaultValue={brand.social.facebook ?? ""} />
        <F label="Instagram" name="instagram" type="url" defaultValue={brand.social.instagram ?? ""} />
        <F label="YouTube" name="youtube" type="url" defaultValue={brand.social.youtube ?? ""} />
        <F label="TikTok" name="tiktok" type="url" defaultValue={brand.social.tiktok ?? ""} />
      </Group>
    </SettingsForm>
  );
}

export function ThemeForm({ brand, versions, readOnly }: BrandProps) {
  return (
    <SettingsForm action={saveThemeSettings} versions={versions} label="Save theme" readOnly={readOnly}>
      <div className="flex flex-wrap gap-4 sm:col-span-2">
        {(["primary", "accent", "surface", "sale"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2 text-sm">
            <input type="color" name={k} defaultValue={brand.colors[k]} className="h-9 w-12 rounded border" />
            {{ primary: "Main colour", accent: "Highlight", surface: "Background tint", sale: "Sale price" }[k]}
          </label>
        ))}
      </div>
      <Area
        label="Default top bar text"
        name="announcement"
        defaultValue={brand.announcement}
        maxLength={400}
        hint="Used when the announcement bar below has no text of its own. Leave blank for a welcome line."
      />
      <Area label="Footer text (under the logo)" name="about" defaultValue={brand.about} maxLength={300} />
      <F
        label="Categories to leave out of the footer"
        name="footerHiddenCategories"
        defaultValue={brand.footerHiddenCategories.join(", ")}
        placeholder="health-personal-care"
        hint="The part of the web address after /c/, separated by commas."
        wide
      />
    </SettingsForm>
  );
}

export function SeoForm({ brand, versions, readOnly }: BrandProps) {
  return (
    <SettingsForm action={saveSeoSettings} versions={versions} label="Save search settings" readOnly={readOnly}>
      <F
        label="Homepage title"
        name="defaultTitle"
        defaultValue={brand.seo.defaultTitle}
        required
        maxLength={120}
        hint="Google shows about 60 characters."
        wide
      />
      <Area
        label="Homepage description"
        name="defaultDescription"
        defaultValue={brand.seo.defaultDescription}
        maxLength={200}
        hint="Google shows about 155 characters. Pages without their own description use this too."
      />
      <ImageField
        name="ogImageUrl"
        label="Default share picture"
        value={brand.seo.ogImageUrl}
        shapes={[FREE, { label: "Share picture 1.91:1", value: 1200 / 630 }]}
        hint="Shown when a link to the shop is shared on Facebook, Messenger or WhatsApp. Product pages use their own photo. Best at 1200 x 630 pixels."
      />
    </SettingsForm>
  );
}

export function CustomerMemoryForm({ brand, versions, readOnly }: BrandProps) {
  return (
    <SettingsForm action={saveCustomerMemory} versions={versions} label="Save" readOnly={readOnly}>
      <Switch
        name="customerMemory"
        defaultChecked={brand.customerMemory}
        label="Remember signed-in customers"
        hint="Fills in their saved name, phone and address at checkout and adds a Reorder button to past orders. Nothing is ever ordered automatically."
      />
    </SettingsForm>
  );
}

export function StoreStatusForm({
  value,
  versions,
  readOnly,
}: {
  value: StoreStatus;
  versions: string;
  readOnly: boolean;
}) {
  return (
    <SettingsForm
      action={saveStoreStatus}
      versions={versions}
      label="Save"
      readOnly={readOnly}
      confirm={(f) => {
        const paused = f.get("ordersPaused") === "on";
        if (paused === value.ordersPaused) return null;
        return paused
          ? "Pause new orders? Nobody can order until you turn this off. Browsing keeps working."
          : "Start taking orders again?";
      }}
    >
      <Switch
        name="ordersPaused"
        defaultChecked={value.ordersPaused}
        label="Pause new orders"
        hint="Customers can still browse, but checkout and landing pages refuse new orders and show your message. Existing orders are not affected."
      />
      <Area
        label="Message for customers"
        name="message"
        defaultValue={value.message}
        placeholder={defaultPauseMessage}
        maxLength={300}
      />
    </SettingsForm>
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
  updated_at: string;
};

export function ZonesForm({ zones, readOnly }: { zones: Zone[]; readOnly: boolean }) {
  const versions = JSON.stringify(Object.fromEntries(zones.map((z) => [z.id, z.updated_at])));
  const small = "h-8 w-24 rounded-md border border-input bg-background px-2 text-sm";
  return (
    <SettingsForm
      action={saveZones}
      versions={versions}
      label="Save delivery charges"
      readOnly={readOnly}
      confirm={() => "Change the delivery charges? Customers see and pay the new amounts right away."}
      className="block"
    >
      <div className="-mx-1 min-w-0 overflow-x-auto px-1">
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
      </div>
    </SettingsForm>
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
  versions,
  readOnly,
}: {
  methods: Record<string, boolean>;
  ready: Record<keyof typeof methodLabel, boolean>;
  tax: { rate_bps: number; inclusive: boolean };
  maxCod: number;
  versions: string;
  readOnly: boolean;
}) {
  return (
    <SettingsForm
      action={savePaymentSettings}
      versions={versions}
      label="Save checkout settings"
      readOnly={readOnly}
      confirm={(f) =>
        methods.cod && f.get("cod") !== "on" ? "Turn off cash on delivery? Customers can't choose it any more." : null
      }
      className="text-sm"
    >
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
      <F label="VAT rate (%)" name="vat" type="number" step="0.01" min={0} max={25} defaultValue={tax.rate_bps / 100} />
      <label className="flex items-center gap-2 self-end pb-2">
        <input type="checkbox" name="vat_inclusive" defaultChecked={tax.inclusive} /> Prices already include VAT
      </label>
      <F label="Largest cash on delivery order (৳)" name="max_cod" type="number" min={0} defaultValue={maxCod / 100} />
    </SettingsForm>
  );
}
