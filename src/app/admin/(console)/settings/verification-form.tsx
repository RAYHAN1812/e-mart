"use client";
import type { VerificationSettings } from "@/lib/checkout/verification-settings";
import { field, SettingsForm, Switch } from "./settings-form";
import { saveVerificationSettings } from "./verification-actions";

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

export function VerificationForm({
  value,
  versions,
  readOnly,
}: {
  value: VerificationSettings;
  versions: string;
  readOnly: boolean;
}) {
  return (
    <SettingsForm
      action={saveVerificationSettings}
      versions={versions}
      label="Save verification rules"
      readOnly={readOnly}
      confirm={(f) => {
        const on = f.get("enabled") === "on";
        if (on === value.enabled) return null;
        return on
          ? "Turn on the automatic check? From now on every checkout is looked up, and customers who fail your rules are held for you to review."
          : "Turn off the automatic check? Every checkout becomes a normal order again.";
      }}
    >
      <Switch
        name="enabled"
        defaultChecked={value.enabled}
        label="Check every checkout automatically"
        hint="Customers never see the result."
      />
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
      <Switch
        name="fraudCheckerEnabled"
        defaultChecked={value.fraudCheckerEnabled}
        label="Also look up FraudChecker"
        hint="Shown to staff only, never used for the rate."
      />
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
    </SettingsForm>
  );
}
