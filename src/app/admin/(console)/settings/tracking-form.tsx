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
  const status =
    value.source === "admin"
      ? `Google Tag Manager ${value.gtmId} is set up here. Visitors who accept cookies load it.`
      : value.source === "deployment"
        ? `Using ${value.gtmId} from the deployment settings. Save here to take control of it.`
        : "Google Tag Manager is off.";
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
        Status: {status} Tags load only after the visitor accepts cookies, and no names, phones or addresses are sent. A
        purchase event is sent once per order, and only for real orders.
      </p>
    </SettingsForm>
  );
}
