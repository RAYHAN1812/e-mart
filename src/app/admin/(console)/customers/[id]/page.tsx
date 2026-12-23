import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { StatCard } from "@/components/admin/stat-card";
import { ActionButton } from "@/components/admin/action-button";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { formatBDT } from "@/lib/money";
import type { OrderStatus } from "@/lib/order-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setBlocked } from "../actions";
import { CustomerNoteForm } from "./note-form";

export const metadata: Metadata = { title: "Customer" };
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });

export default function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/admin/customers" className="text-sm text-primary hover:underline">
        Customers
      </Link>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/admin/customers/[id]">, "params">) {
  const ctx = await requirePermission("customers.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createSupabaseServerClient();
  const { data: c } = await db
    .from("customers")
    .select(
      "*, addresses(id, label, address_line, area, district, is_default), notes:customer_notes(id, kind, body, created_at)",
    )
    .eq("id", id)
    .maybeSingle()
    .throwOnError();
  if (!c) notFound();
  const { data: orders } = can(ctx, "orders.read")
    ? await db
        .from("orders")
        .select("number, status, grand_total, placed_at")
        .eq("customer_id", id)
        .order("placed_at", { ascending: false })
        .limit(50)
        .throwOnError()
    : { data: [] };
  const notes = [...(c.notes as { id: string; kind: string; body: string; created_at: string }[])].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  const undelivered = (orders ?? []).filter((o) => ["cancelled", "returned"].includes(o.status)).length;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{c.full_name}</h1>
          <p className="text-sm text-muted-foreground">
            <a href={`tel:${c.phone}`} className="text-primary underline underline-offset-2">
              {c.phone}
            </a>
            {c.email ? `, ${c.email}` : ""}, customer since {day(c.created_at)} From
          </p>
        </div>
        {can(ctx, "customers.write") ? (
          <ActionButton
            action={setBlocked}
            fields={{ customerId: c.id, blocked: String(!c.is_blocked) }}
            question={c.is_blocked ? undefined : "Block this customer? They can't place new orders."}
            yes="Block"
            variant={c.is_blocked ? "outline" : "destructive"}
          >
            {c.is_blocked ? "Unblock customer" : "Block customer"}
          </ActionButton>
        ) : null}
      </div>
      {c.is_blocked ? (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          Blocked: this customer can&apos;t place new orders.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Orders" value={String(c.order_count)} />
        <StatCard label="Delivered" value={String(c.delivered_count)} />
        <StatCard label="Cancelled or returned" value={String(undelivered)} />
        <StatCard label="Total spent" value={formatBDT(c.total_spent)} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-lg border bg-card">
          <h2 className="p-4 pb-2 text-sm font-medium">Orders</h2>
          <ul className="divide-y border-t text-sm">
            {(orders ?? []).map((o) => (
              <li key={o.number} className="flex items-center gap-3 px-4 py-2">
                <Link href={`/admin/orders/${o.number}`} className="font-medium hover:underline">
                  {displayOrderNumber(o.number)}
                </Link>
                <span className="text-muted-foreground">{day(o.placed_at)}</span>
                <span className="ml-auto">
                  <OrderStatusBadge status={o.status as OrderStatus} />
                </span>
                <span className="tabular w-24 text-right">{formatBDT(o.grand_total)}</span>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-5">
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-2 font-medium">Addresses</h2>
            {(
              c.addresses as {
                id: string;
                label: string;
                address_line: string;
                area: string;
                district: string;
                is_default: boolean;
              }[]
            ).map((a) => (
              <p key={a.id} className="mb-1.5">
                {a.label}
                {a.is_default ? " (default)" : ""}: {a.address_line}, {a.area}, {a.district}
              </p>
            ))}
            {(c.addresses as unknown[]).length === 0 ? (
              <p className="text-muted-foreground">No saved addresses.</p>
            ) : null}
          </section>
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Notes and support</h2>
            {can(ctx, "customers.write") ? <CustomerNoteForm customerId={c.id} /> : null}
            <ul className="mt-3 space-y-2 text-sm">
              {notes.map((n) => (
                <li key={n.id} className="rounded-md bg-secondary p-3">
                  <p className="whitespace-pre-line">{n.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {n.kind === "support" ? "Support conversation" : "Note"}, {day(n.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
