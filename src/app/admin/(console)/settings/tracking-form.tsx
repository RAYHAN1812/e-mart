"use client";
import type { TrackingConfig } from "@/lib/tracking/config";
import { F, SettingsForm, Switch } from "./settings-form";
import { saveTrackingSettings } from "./tracking-actions";

export function TrackingForm({
  value,
  saved,
  versions,
  readOnly,
}: {
  value: TrackingConfig;
  saved: { gtmEnabled: boolean; gtmId: string };
  versions: string;
  readOnly: boolean;
}) {
  return (
    <SettingsForm action={saveTrackingSettings} versions={versions} label="Save tracking settings" readOnly={readOnly}>
      <Switch
        name="gtmEnabled"
        defaultChecked={saved.gtmEnabled || value.source !== "none"}
        label="Load Google Tag Manager"
      />
      <F
        label="Container id"
        name="gtmId"
        defaultValue={saved.gtmId || value.gtmId}
        placeholder="GTM-ABC123"
        maxLength={20}
        hint="Letters and numbers only. Scripts can't be pasted here."
      />
      <Switch
        name="ecommerce"
        defaultChecked={value.ecommerce}
        label="Send shopping events"
        hint="view_item, add_to_cart, begin_checkout and purchase."
      />
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Tags load on the first visit, without a cookie question. A purchase event is sent once per order, and only for
        real orders. It is the only event with the customer&apos;s name, phone and address (user_data), so in Tag
        Manager use those only in your ads tags, never in Google Analytics.
      </p>
    </SettingsForm>
  );
}
