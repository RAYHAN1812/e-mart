import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, field, submitBtn } from "@/components/admin/action-form";
import { CourierManagement } from "@/components/admin/courier-management";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnDate } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { createPurchaseOrder, saveSupplier } from "./actions";
import { poStatusLabel, poStatusTone } from "./status";

export const metadata: Metadata = { title: "Suppliers & purchases" };

export default function SuppliersPage({ searchParams }: PageProps<"/admin/suppliers">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <h1 className="text-xl font-semibold">Suppliers & purchases</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <SuppliersContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Supplier = {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  is_active: boolean;
};
type Po = {
  id: string;
  number: string;
  status: string;
  expected_at: string | null;
  created_at: string;
  supplier: { name: string } | null;
  items: { quantity: number; unit_cost: number }[];
};

const label = "grid gap-1 text-xs text-muted-foreground";

function SupplierFields({ s }: { s?: Supplier }) {
  return (
    <div className="grid items-end gap-2 sm:grid-cols-3 lg:grid-cols-[1.2fr_1fr_1fr_1fr_1.4fr_auto_auto]">
      {s ? <input type="hidden" name="id" value={s.id} /> : null}
      <label className={label}>
        Company name
        <input name="name" defaultValue={s?.name} required className={field} />
      </label>
      <label className={label}>
        Contact person
        <input name="contact_name" defaultValue={s?.contact_name ?? ""} className={field} />
      </label>
      <label className={label}>
        Phone
        <input name="phone" defaultValue={s?.phone ?? ""} inputMode="tel" className={field} />
      </label>
      <label className={label}>
        Email
        <input name="email" type="email" defaultValue={s?.email ?? ""} className={field} />
      </label>
      <label className={label}>
        Address
        <input name="address" defaultValue={s?.address ?? ""} className={field} />
      </label>
      {s ? (
        <label className="flex h-9 items-center gap-2 text-sm">
          <input type="checkbox" name="is_active" defaultChecked={s.is_active} /> Active
        </label>
      ) : (
        <span />
      )}
      <button type="submit" className={submitBtn}>
        {s ? "Save" : "Add"}
      </button>
    </div>
  );
}

async function SuppliersContent({ searchParams }: Pick<PageProps<"/admin/suppliers">, "searchParams">) {
  const ctx = await requirePermission("inventory.read");
  const sp = await searchParams;
  const canReadOrders = can(ctx, "orders.read");
  const canWriteOrders = can(ctx, "orders.write");
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const activeTab = rawTab === "couriers" && canReadOrders ? "couriers" : "suppliers";

  const tabs = canReadOrders ? (
    <nav aria-label="Suppliers sections" className="flex flex-wrap gap-2 border-b pb-2">
      <Link
        href="/admin/suppliers"
        aria-current={activeTab === "suppliers" ? "page" : undefined}
        className={cn(
          "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
          activeTab === "suppliers"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-secondary hover:text-foreground",
        )}
      >
        Suppliers & purchase orders
      </Link>
      <Link
        href="/admin/suppliers?tab=couriers"
        aria-current={activeTab === "couriers" ? "page" : undefined}
        className={cn(
          "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
          activeTab === "couriers"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-secondary hover:text-foreground",
        )}
      >
        Courier Management
      </Link>
    </nav>
  ) : null;

  if (activeTab === "couriers") {
    return (
      <div className="space-y-4">
        {tabs}
        <CourierManagement
          searchParams={sp}
          basePath="/admin/suppliers"
          extraParams={{ tab: "couriers" }}
          canWrite={canWriteOrders}
        />
      </div>
    );
  }

  const canWrite = can(ctx, "inventory.write");
  const db = await createSupabaseServerClient();
  const [{ data: suppliers }, { data: pos }] = await Promise.all([
    db
      .from("suppliers")
      .select("id, name, contact_name, phone, email, address, is_active")
      .order("name")
      .returns<Supplier[]>(),
    db
      .from("purchase_orders")
      .select(
        "id, number, status, expected_at, created_at, supplier:suppliers(name), items:purchase_order_items(quantity, unit_cost)",
      )
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<Po[]>(),
  ]);
  const active = (suppliers ?? []).filter((s) => s.is_active);
  return (
    <div className="space-y-4">
      {tabs}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="space-y-3">
          <h2 className="font-medium">Purchase orders</h2>
          {canWrite && active.length ? (
            <div className="rounded-lg border bg-card p-4">
              <h3 className="mb-3 text-sm font-medium">New purchase order</h3>
              <ActionForm action={createPurchaseOrder}>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className={label}>
                    Supplier
                    <select name="supplier_id" required className={field} defaultValue="">
                      <option value="" disabled>
                        Choose
                      </option>
                      {active.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={label}>
                    Expected arrival date
                    <input type="date" name="expected_at" className={field} />
                  </label>
                </div>
                <label className={label}>
                  Products (one per line: SKU, quantity, unit cost in taka)
                  <textarea
                    name="lines"
                    required
                    rows={4}
                    placeholder={"SM-TSHIRT-M, 20, 250\nSM-CASE-01, 50, 80"}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
                  />
                </label>
                <label className={label}>
                  Note
                  <input name="notes" className={field} />
                </label>
                <button type="submit" className={submitBtn}>
                  Create order
                </button>
              </ActionForm>
            </div>
          ) : null}
          <ul className="divide-y rounded-lg border bg-card text-sm">
            {(pos ?? []).map((po) => {
              const total = po.items.reduce((s, i) => s + i.quantity * i.unit_cost, 0);
              return (
                <li key={po.id}>
                  <Link href={`/admin/suppliers/po/${po.id}`} className="flex items-center gap-3 p-3 hover:bg-muted/50">
                    <span className="font-medium">{po.number}</span>
                    <Badge tone={poStatusTone(po.status)}>{poStatusLabel(po.status)}</Badge>
                    <span className="text-muted-foreground">{po.supplier?.name}</span>
                    <span className="tabular ml-auto">{formatBDT(total)}</span>
                    <span className="text-xs text-muted-foreground">{bnDate(po.created_at)}</span>
                  </Link>
                </li>
              );
            })}
            {!pos?.length ? <li className="p-6 text-center text-muted-foreground">No purchase orders yet.</li> : null}
          </ul>
        </section>
        <section className="space-y-3">
          <h2 className="font-medium">Supplier</h2>
          {canWrite ? (
            <div className="rounded-lg border bg-card p-4">
              <ActionForm action={saveSupplier} resetOnSuccess>
                <SupplierFields />
              </ActionForm>
            </div>
          ) : null}
          <ul className="divide-y rounded-lg border bg-card">
            {(suppliers ?? []).map((s) => (
              <li key={s.id} className="space-y-2 p-3">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{s.name}</span>
                  {s.is_active ? null : <Badge>Off</Badge>}
                  <span className="text-muted-foreground">{s.phone}</span>
                </div>
                {canWrite ? (
                  <details>
                    <summary className="cursor-pointer text-xs text-primary">Edit</summary>
                    <ActionForm action={saveSupplier} className="mt-2">
                      <SupplierFields s={s} />
                    </ActionForm>
                  </details>
                ) : null}
              </li>
            ))}
            {!suppliers?.length ? (
              <li className="p-6 text-center text-sm text-muted-foreground">No suppliers. Add one first.</li>
            ) : null}
          </ul>
        </section>
      </div>
    </div>
  );
}
