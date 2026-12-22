"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { TrackingConfig } from "@/lib/tracking/config";
import { saveTrackingSettings } from "./tracking-actions";

export function TrackingForm({
  value,
  saved,
  readOnly,
}: {
  value: TrackingConfig;
  saved: { gtmEnabled: boolean; gtmId: string };
  readOnly: boolean;
}) {
  const [s, action, pending] = useActionState(saveTrackingSettings, {});
  const status =
    value.source === "admin"
      ? `Google Tag Manager ${value.gtmId} is set up here. Visitors who accept cookies load it.`
      : value.source === "deployment"
        ? `Using ${value.gtmId} from the deployment settings. Save here to take control of it.`
        : "Google Tag Manager is off.";
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <fieldset disabled={readOnly} className="contents">
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="gtmEnabled" defaultChecked={saved.gtmEnabled || value.source !== "none"} />
          Load Google Tag Manager
        </label>
        <label className="grid gap-1 text-sm">
          Container id
          <input
            name="gtmId"
            defaultValue={saved.gtmId || value.gtmId}
            placeholder="GTM-ABC123"
            maxLength={20}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
          <span className="text-xs text-muted-foreground">
            Letters and numbers only. Scripts can&apos;t be pasted here.
          </span>
        </label>
        <label className="flex items-center gap-2 self-center text-sm">
          <input type="checkbox" name="ecommerce" defaultChecked={value.ecommerce} />
          Send shopping events (view_item, add_to_cart, begin_checkout, purchase)
        </label>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Status: {status} Tags load only after the visitor accepts cookies, and no names, phones or addresses are sent.
          A purchase event is sent once per order, and only for real orders.
        </p>
        {!readOnly ? (
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit" size="sm" disabled={pending}>
              Save tracking settings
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
        ) : null}
      </fieldset>
    </form>
  );
}
