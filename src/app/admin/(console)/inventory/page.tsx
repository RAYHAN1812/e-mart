import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { AdjustForm } from "./adjust-form";

export const metadata: Metadata = { title: "Inventory" };

const reasonLabel: Record<string, string> = {
  purchase: "Received",
  adjustment: "Count correction",
  damage: "Damaged",
  return_restock: "Customer return",
  initial: "Opening stock",
  order_reserved: "Reserved for order",
  order_released: "Released from order",
  order_shipped: "Shipped",
};

export default function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <h1 className="text-xl font-semibold">Inventory</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  variant_id: string;
  on_hand: number;
  reserved: number;
  low_stock_threshold: number;
  track_inventory: boolean;
  variant: { sku: string; title: string; is_active: boolean; product: { id: string; name: string; status: string } };
};

async function Content({ searchParams }: Pick<PageProps<"/admin/inventory">, "searchParams">) {
  const ctx = await requirePermission("inventory.read");
  const sp = await searchParams;
  const filter = sp.filter === "low" || sp.filter === "out" ? sp.filter : "all";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60).toLowerCase() : "";
  const db = await createSupabaseServerClient();
  const [{ data }, { data: moves }] = await Promise.all([
    db
      .from("inventory_levels")
      .select(
        "variant_id, on_hand, reserved, low_stock_threshold, track_inventory, variant:product_variants!inner(sku, title, is_active, product:products!inner(id, name, status))",
      )
      .eq("variant.is_active", true)
      .throwOnError(),
    db
      .from("stock_movements")
      .select("id, reason, on_hand_change, reserved_change, note, created_at, variant:product_variants(sku)")
      .order("created_at", { ascending: false })
      .limit(15)
      .throwOnError(),
  ]);
  let rows = ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, available: r.on_hand - r.reserved }));
  if (q)
    rows = rows.filter(
      (r) => r.variant.sku.toLowerCase().includes(q) || r.variant.product.name.toLowerCase().includes(q),
    );
  if (filter === "low") rows = rows.filter((r) => r.track_inventory && r.available <= r.low_stock_threshold);
  if (filter === "out") rows = rows.filter((r) => r.track_inventory && r.available <= 0);
  rows.sort((a, b) => a.available - b.available || a.variant.product.name.localeCompare(b.variant.product.name));
  const write = can(ctx, "inventory.write");
  const tabs = [
    ["all", "All"],
    ["low", "Low stock"],
    ["out", "Out of stock"],
  ] as const;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map(([k, l]) => (
          <Link
            key={k}
            href={k === "all" ? "/admin/inventory" : `/admin/inventory?filter=${k}`}
            aria-current={filter === k ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm",
              filter === k ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
            )}
          >
            {l}
          </Link>
        ))}
        <form key={q} className="ml-auto" role="search">
          {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search SKU or product"
            aria-label="Search inventory"
            className="h-9 w-60 rounded-md border border-input bg-card px-3 text-sm"
          />
        </form>
      </div>
      <div role="region" aria-label="Stock" tabIndex={0} className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-normal">Product</th>
              <th className="px-4 py-2.5 font-normal">SKU</th>
              <th className="px-4 py-2.5 text-right font-normal">On hand</th>
              <th className="px-4 py-2.5 text-right font-normal">Reserved</th>
              <th className="px-4 py-2.5 text-right font-normal">Available</th>
              {write ? <th className="px-4 py-2.5 font-normal">Change stock</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.variant_id}>
                <td className="px-4 py-2">
                  <Link href={`/admin/products/${r.variant.product.id}`} className="hover:underline">
                    {r.variant.product.name}
                  </Link>
                  {r.variant.title !== "Default" ? (
                    <span className="text-muted-foreground">, {r.variant.title}</span>
                  ) : null}
                </td>
                <td className="px-4 py-2 text-muted-foreground">{r.variant.sku}</td>
                <td className="tabular px-4 py-2 text-right">{r.track_inventory ? r.on_hand : "Not tracked"}</td>
                <td className="tabular px-4 py-2 text-right">{r.reserved}</td>
                <td
                  className={cn(
                    "tabular px-4 py-2 text-right font-medium",
                    r.track_inventory && r.available <= 0
                      ? "text-destructive"
                      : r.track_inventory && r.available <= r.low_stock_threshold
                        ? "text-warning"
                        : "",
                  )}
                >
                  {r.track_inventory ? r.available : "–"}
                </td>
                {write ? (
                  <td className="px-4 py-1.5">
                    <AdjustForm variantId={r.variant_id} />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">Nothing here.</p> : null}
      </div>
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 text-sm font-medium">Recent stock changes</h2>
        <ul className="divide-y text-sm">
          {(
            (moves ?? []) as unknown as {
              id: number;
              reason: string;
              on_hand_change: number;
              reserved_change: number;
              note: string | null;
              created_at: string;
              variant: { sku: string } | null;
            }[]
          ).map((m) => (
            <li key={m.id} className="flex flex-wrap gap-x-4 py-1.5">
              <span className="w-40 text-muted-foreground">
                {new Date(m.created_at).toLocaleString("en-GB", {
                  day: "numeric",
                  month: "short",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: "Asia/Dhaka",
                })}
              </span>
              <span className="w-56">{m.variant?.sku}</span>
              <span className="w-40">{reasonLabel[m.reason] ?? m.reason}</span>
              <span className="tabular">
                {m.on_hand_change
                  ? `${m.on_hand_change > 0 ? "+" : ""}${m.on_hand_change} on hand`
                  : `${m.reserved_change > 0 ? "+" : ""}${m.reserved_change} reserved`}
              </span>
              {m.note ? <span className="text-muted-foreground">{m.note}</span> : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
