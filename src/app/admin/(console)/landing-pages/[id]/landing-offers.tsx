"use client";
import { formatBDT } from "@/lib/money";
import type { LandingOffer } from "@/lib/landing/config";
import type { PreviewProduct } from "./live-preview";
import { fieldCls } from "./form-bits";

/** "123.45" to 12345 paisa without floating point. Empty or invalid returns null. */
export function takaToPaisa(text: string): number | null {
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
}
export function paisaToTaka(p: number | null | undefined): string {
  if (p == null) return "";
  const rest = p % 100;
  return `${Math.floor(p / 100)}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}

/**
 * Prices for this landing page only. The store's own prices are never changed. At checkout the database applies the
 * price below only for orders placed from this published page, and never charges more than the normal price.
 */
export function LandingOffersEditor({
  variants,
  items,
  onChange,
  canWrite,
}: {
  variants: PreviewProduct["variants"];
  items: LandingOffer[];
  onChange: (items: LandingOffer[]) => void;
  canWrite: boolean;
}) {
  if (!variants.length) return <p className="text-xs text-muted-foreground">Choose a product first.</p>;
  const upsert = (variantId: string, patch: Partial<LandingOffer> | null) => {
    const rest = items.filter((o) => o.variant_id !== variantId);
    if (patch === null) return onChange(rest);
    const cur = items.find((o) => o.variant_id === variantId);
    onChange([...rest, { variant_id: variantId, price: 1, original_price: null, enabled: true, ...cur, ...patch }]);
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Leave the landing price empty to use the normal price. A landing price above the normal price is ignored at
        checkout. The &quot;original price&quot; is only the struck-through price shown here.
      </p>
      <ul className="space-y-2">
        {variants.map((v) => {
          const o = items.find((x) => x.variant_id === v.id);
          return (
            <li
              key={v.id}
              data-offer={v.id}
              className="grid gap-2 rounded-lg border bg-secondary/10 p-3 sm:grid-cols-4"
            >
              <div className="text-sm sm:col-span-1">
                <p className="font-medium">{v.title}</p>
                <p className="text-xs text-muted-foreground">Store price {formatBDT(v.price)}</p>
              </div>
              <label className="grid gap-1 text-xs">
                Landing price (৳)
                <input
                  className={fieldCls}
                  inputMode="decimal"
                  disabled={!canWrite}
                  aria-label={`${v.title} landing price`}
                  defaultValue={paisaToTaka(o?.price)}
                  placeholder="Normal price"
                  onChange={(e) => {
                    const p = takaToPaisa(e.target.value);
                    if (e.target.value.trim() === "") upsert(v.id, null);
                    else if (p != null && p > 0) upsert(v.id, { price: p });
                  }}
                />
              </label>
              <label className="grid gap-1 text-xs">
                Original price shown (৳)
                <input
                  className={fieldCls}
                  inputMode="decimal"
                  disabled={!canWrite || !o}
                  aria-label={`${v.title} original price`}
                  defaultValue={paisaToTaka(o?.original_price)}
                  placeholder="Store compare price"
                  onChange={(e) => {
                    const p = takaToPaisa(e.target.value);
                    if (e.target.value.trim() === "") upsert(v.id, { original_price: null });
                    else if (p != null && p > 0) upsert(v.id, { original_price: p });
                  }}
                />
              </label>
              <label className="flex items-end gap-1.5 pb-2 text-xs">
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={o?.enabled ?? false}
                  disabled={!canWrite || !o}
                  onChange={(e) => upsert(v.id, { enabled: e.target.checked })}
                />
                Use this price
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
