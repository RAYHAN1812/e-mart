"use client";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import type { LandingConfig } from "@/lib/landing/config";
import { currentTimeMs, inWindow } from "@/lib/landing/layout";
import { fieldCls } from "./form-bits";

/** Start and end of the page's special offer. Checkout uses the same dates for the landing prices. */
export function LandingCampaignEditor({
  value,
  onChange,
  canWrite,
}: {
  value: LandingConfig["campaign"];
  onChange: (p: Partial<LandingConfig["campaign"]>) => void;
  canWrite: boolean;
}) {
  const [now] = useState(currentTimeMs);
  const open = inWindow(value, now);
  const state =
    !value.starts_at && !value.ends_at
      ? "No dates: landing prices and the offer text are always on."
      : open
        ? "Running now."
        : value.starts_at && !inWindow({ starts_at: value.starts_at, ends_at: "" }, now)
          ? "Not started yet. Normal prices show and are charged."
          : "Ended. Normal prices show and are charged.";
  const wrong = value.starts_at && value.ends_at && value.starts_at >= value.ends_at;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-xs">
          Campaign name (only staff see it)
          <Input
            value={value.name}
            maxLength={80}
            disabled={!canWrite}
            placeholder="Eid offer"
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </label>
        <label className="grid gap-1 text-xs">
          Starts (Dhaka time)
          <input
            type="datetime-local"
            className={fieldCls}
            value={value.starts_at}
            disabled={!canWrite}
            onChange={(e) => onChange({ starts_at: e.target.value })}
          />
        </label>
        <label className="grid gap-1 text-xs">
          Ends (Dhaka time)
          <input
            type="datetime-local"
            className={fieldCls}
            value={value.ends_at}
            disabled={!canWrite}
            onChange={(e) => onChange({ ends_at: e.target.value })}
          />
        </label>
      </div>
      {wrong ? (
        <p role="alert" className="text-xs text-destructive">
          The campaign must end after it starts.
        </p>
      ) : (
        <p role="status" className="text-xs text-muted-foreground">
          {state}
        </p>
      )}
    </div>
  );
}
