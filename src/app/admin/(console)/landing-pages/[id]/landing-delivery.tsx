"use client";
import { Input } from "@/components/ui/input";
import type { DeliveryFees } from "@/lib/checkout/types";
import type { LandingDelivery } from "@/lib/landing/config";
import { formatBDT } from "@/lib/money";
import { Money } from "./landing-packs";

/** Delivery charges and texts of one landing page. An empty charge keeps the shop's own. */
export function LandingDeliveryEditor({
  delivery: d,
  fees,
  canWrite,
  onChange,
}: {
  delivery: LandingDelivery;
  /** What the shop charges now. */
  fees?: DeliveryFees;
  canWrite: boolean;
  onChange: (patch: Partial<LandingDelivery>) => void;
}) {
  const hint = (own: number | null, shop: number | null | undefined) => {
    if (shop === null) return "The shop doesn’t deliver here now.";
    if (own === 0) return "Free delivery";
    if (own !== null) return "Charged on this page";
    return shop === undefined ? "Empty: the shop’s charge" : `Empty: the shop’s charge, ${formatBDT(shop)}`;
  };
  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="accent-primary"
          checked={d.custom}
          disabled={!canWrite}
          onChange={(e) => onChange({ custom: e.target.checked })}
        />
        Use own delivery charges on this page
      </label>
      {d.custom ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Money
            label="Inside Dhaka (৳, 0 for free)"
            hint={hint(d.inside, fees?.inside)}
            value={d.inside}
            zero
            disabled={!canWrite}
            onChange={(inside) => onChange({ inside })}
          />
          <Money
            label="Outside Dhaka (৳, 0 for free)"
            hint={hint(d.outside, fees?.outside)}
            value={d.outside}
            zero
            disabled={!canWrite}
            onChange={(outside) => onChange({ outside })}
          />
          <label className="grid content-start gap-1 text-xs font-medium sm:col-span-2">
            Text when delivery is free (empty: nothing is shown)
            <Input
              value={d.free_text}
              maxLength={60}
              disabled={!canWrite}
              onChange={(e) => onChange({ free_text: e.target.value })}
            />
          </label>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            A product’s own “free delivery from N pieces” still makes delivery free.
          </p>
        </div>
      ) : null}
      <label className="grid gap-1 text-xs font-medium">
        Delivery text under the delivery areas (optional)
        <Input
          value={d.note}
          maxLength={200}
          disabled={!canWrite}
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </label>
    </div>
  );
}
