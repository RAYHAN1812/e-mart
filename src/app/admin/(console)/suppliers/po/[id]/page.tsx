import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnDate, bnNum } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { poStatusLabel, poStatusTone } from "../../status";
import { PoActions } from "./po-actions";

export const metadata: Metadata = { title: "Purchase orders" };

export default function PoPage({ params }: PageProps<"/admin/suppliers/po/[id]">) {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href="/admin/suppliers" className="text-sm text-primary hover:underline">
        ← All purchase orders
      </Link>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Po params={params} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  number: string;
  status: string;
  expected_at: string | null;
  notes: string | null;
  created_at: string;
  supplier: { name: string; phone: string | null; contact_name: string | null } | null;
  items: {
    id: string;
    quantity: number;
    received_quantity: number;
    unit_cost: number;
    variant: { sku: string; title: string; product: { name: string } | null } | null;
  }[];
};

async function Po({ params }: Pick<PageProps<"/admin/suppliers/po/[id]">, "params">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requirePermission("inventory.read");
  const db = await createSupabaseServerClient();
  const { data: po } = await db
    .from("purchase_orders")
    .select(
      "id, number, status, expected_at, notes, created_at, supplier:suppliers(name, phone, contact_name), items:purchase_order_items(id, quantity, received_quantity, unit_cost, variant:product_variants(sku, title, product:products(name)))",
    )
    .eq("id", id)
    .maybeSingle<Row>()
    .throwOnError();
  if (!po) notFound();
  const total = po.items.reduce((s, i) => s + i.quantity * i.unit_cost, 0);
  const open = po.status === "draft" || po.status === "ordered" || po.status === "partially_received";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{po.number}</h1>
        <Badge tone={poStatusTone(po.status)}>{poStatusLabel(po.status)}</Badge>
        <span className="text-sm text-muted-foreground">Created: {bnDate(po.created_at)}</span>
      </div>
      <section className="grid gap-2 rounded-lg border bg-card p-4 text-sm sm:grid-cols-3">
        <div>
          <div className="text-xs text-muted-foreground">Supplier</div>
          {po.supplier?.name}
          {po.supplier?.phone ? <div className="text-muted-foreground">{po.supplier.phone}</div> : null}
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Expected date</div>
          {po.expected_at ? bnDate(po.expected_at) : "—"}
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Note</div>
          {po.notes || "—"}
        </div>
      </section>
      <section aria-label="Products on this order" tabIndex={0} className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3 font-medium">Product</th>
              <th className="p-3 font-medium">SKU</th>
              <th className="p-3 text-right font-medium">Quantity</th>
              <th className="p-3 text-right font-medium">Received</th>
              <th className="p-3 text-right font-medium">Unit cost</th>
              <th className="p-3 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {po.items.map((i) => (
              <tr key={i.id}>
                <td className="p-3">
                  {i.variant?.product?.name}
                  <span className="text-muted-foreground"> {i.variant?.title}</span>
                </td>
                <td className="p-3 font-mono text-xs">{i.variant?.sku}</td>
                <td className="tabular p-3 text-right">{bnNum(i.quantity)}</td>
                <td className="tabular p-3 text-right">{bnNum(i.received_quantity)}</td>
                <td className="tabular p-3 text-right">{formatBDT(i.unit_cost)}</td>
                <td className="tabular p-3 text-right">{formatBDT(i.unit_cost * i.quantity)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t font-medium">
              <td className="p-3" colSpan={5}>
                Grand total
              </td>
              <td className="tabular p-3 text-right">{formatBDT(total)}</td>
            </tr>
          </tfoot>
        </table>
      </section>
      {open && can(ctx, "inventory.write") ? <PoActions id={po.id} /> : null}
    </>
  );
}
