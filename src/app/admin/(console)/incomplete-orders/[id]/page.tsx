import { displayOrderNumber } from "@/lib/order-number";
import { Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { Suspense } from "react";
import { OrderSummary } from "@/components/checkout/order-summary";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can, canViewRisk } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnDateTime } from "@/lib/bn";
import { getQuote } from "@/lib/checkout/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { draftStatus, riskStatuses } from "../status";
import { ConvertForm, DraftStatusForm, HeldActions } from "./draft-forms";
import { VerificationSummary } from "@/components/admin/verification-summary";
import type { Verification } from "@/lib/checkout/verification";

export const metadata: Metadata = { title: "Incomplete orders" };

export default function DraftPage({ params }: PageProps<"/admin/incomplete-orders/[id]">) {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href="/admin/incomplete-orders" className="text-sm text-muted-foreground hover:underline">
        ← Incomplete orders
      </Link>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Draft params={params} />
      </Suspense>
    </div>
  );
}

type DraftRow = {
  id: string;
  status: keyof typeof draftStatus;
  source: string;
  customer_name: string | null;
  phone: string | null;
  email: string | null;
  division: string | null;
  district: string | null;
  area: string | null;
  address_line: string | null;
  note: string | null;
  staff_note: string | null;
  items: { variant_id: string; quantity: number; landing?: string }[];
  attribution: Record<string, string>;
  order_id: string | null;
  created_at: string;
  updated_at: string;
  orders: { number: string } | null;
  verification: Verification | null;
  hold_reason: string | null;
  held_at: string | null;
  payment_method: string | null;
  coupon_code: string | null;
  expected_total: number | null;
};

async function Draft({ params }: Pick<PageProps<"/admin/incomplete-orders/[id]">, "params">) {
  const ctx = await requirePermission("orders.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await createSupabaseServerClient();
  const { data: d } = await db.from("checkout_drafts").select("*, orders(number)").eq("id", id).maybeSingle<DraftRow>();
  if (!d) notFound();
  // Held, approved and rejected checkouts contain fraud-check details: not for staff who cannot view risk.
  if (riskStatuses.includes(d.status) && !canViewRisk(ctx)) forbidden();
  const quote = d.items.length ? await getQuote(d.items, d.district ?? "", d.area ?? "") : null;
  const [label, tone] = draftStatus[d.status];
  const canWrite = can(ctx, "orders.write");

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{d.customer_name || "No name given"}</h1>
          <Badge tone={tone}>{label}</Badge>
          {d.orders?.number ? (
            <Link href={`/admin/orders/${d.orders.number}`} className="text-sm text-primary underline">
              Order {displayOrderNumber(d.orders.number)}
            </Link>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">
          First seen {bnDateTime(d.created_at)}, last updated {bnDateTime(d.updated_at)}.{" "}
          {d.phone ? (
            <a href={`tel:${d.phone}`} className="inline-flex items-center gap-1 text-primary underline">
              <Phone className="size-3.5" aria-hidden /> {d.phone} Call
            </a>
          ) : null}
        </p>
        {d.verification || d.status === "held" ? (
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-medium">Delivery-history check</h2>
            <VerificationSummary v={d.verification} />
            {canWrite && d.status === "held" ? <HeldActions id={d.id} /> : null}
          </section>
        ) : null}
        {d.status === "held" || d.status === "approved" || d.status === "rejected" ? (
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-2 font-medium">Submitted details</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {[
                ["Name", d.customer_name],
                ["Phone", d.phone],
                ["Address", d.address_line],
                ["Area", [d.area, d.district, d.division].filter(Boolean).join(", ")],
                ["Delivery note", d.note],
                ["Payment", d.payment_method],
                ["Coupon", d.coupon_code],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd>{v || "–"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
        {["held", "approved", "rejected"].includes(d.status) ? null : (
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-medium">Check the details and create the order</h2>
            {canWrite ? (
              <ConvertForm
                id={d.id}
                disabled={d.status !== "open"}
                initial={{
                  name: d.customer_name ?? "",
                  phone: d.phone ?? "",
                  note: d.note ?? "",
                  division: d.division ?? "",
                  district: d.district ?? "",
                  area: d.area ?? "",
                  address: d.address_line ?? "",
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">You don’t have permission to create orders.</p>
            )}
          </section>
        )}
      </div>
      <aside className="space-y-4">
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-medium">What was in the cart</h2>
          {quote ? <OrderSummary quote={quote} /> : <p className="text-sm text-muted-foreground">No products.</p>}
        </section>
        {canWrite ? (
          <section className="rounded-lg border bg-card p-4">
            <DraftStatusForm id={d.id} status={d.status} staffNote={d.staff_note ?? ""} />
          </section>
        ) : null}
        {Object.keys(d.attribution ?? {}).length ? (
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-2 font-medium">Source</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {Object.entries(d.attribution).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="truncate">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
