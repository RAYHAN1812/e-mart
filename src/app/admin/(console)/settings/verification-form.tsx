"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { VerificationSettings } from "@/lib/checkout/verification-settings";
import { saveVerificationSettings } from "./verification-actions";

const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

function Rule({ label, name, value }: { label: string; name: string; value: "allow" | "hold" }) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <select name={name} defaultValue={value} className={field}>
        <option value="allow">Continue with the normal order</option>
        <option value="hold">Save as an incomplete order for review</option>
      </select>
    </label>
  );
}

export function VerificationForm({ value, readOnly }: { value: VerificationSettings; readOnly: boolean }) {
  const [s, action, pending] = useActionState(saveVerificationSettings, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <fieldset disabled={readOnly} className="contents">
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="enabled" defaultChecked={value.enabled} />
          Check every checkout automatically (customers never see the result)
        </label>
        <label className="grid gap-1 text-sm">
          Minimum Steadfast success rate (%)
          <input
            className={field}
            type="number"
            name="minSteadfastRate"
            min={0}
            max={100}
            step="0.01"
            defaultValue={value.minSteadfastRate}
            required
          />
          <span className="text-xs text-muted-foreground">A customer at exactly this rate passes.</span>
        </label>
        <Rule label="Rate is below the minimum" name="onLowRate" value={value.onLowRate} />
        <Rule label="Steadfast has no history for the number" name="onNoHistory" value={value.onNoHistory} />
        <Rule
          label="Steadfast is unavailable (error, timeout, limit)"
          name="onSteadfastUnavailable"
          value={value.onSteadfastUnavailable}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="fraudCheckerEnabled" defaultChecked={value.fraudCheckerEnabled} />
          Also look up FraudChecker (shown to staff only, never used for the rate)
        </label>
        <Rule
          label="FraudChecker is unavailable"
          name="onFraudCheckerUnavailable"
          value={value.onFraudCheckerUnavailable}
        />
        <label className="grid gap-1 text-sm">
          Longest wait for the providers (seconds)
          <input
            className={field}
            type="number"
            name="timeoutSeconds"
            min={2}
            max={10}
            step={1}
            defaultValue={value.timeoutSeconds}
            required
          />
          <span className="text-xs text-muted-foreground">
            The customer waits this long at most. After that the &quot;unavailable&quot; rules apply.
          </span>
        </label>
        <p className="self-center text-xs text-muted-foreground">
          Pathao history: not available. Pathao has no official customer-history service, so there is nothing to switch
          on.
        </p>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Results are cached for 6 hours per phone number and the shop makes at most 30 lookups an hour per provider.
        </p>
        {!readOnly ? (
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit" size="sm" disabled={pending}>
              Save verification rules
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
