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
import { paymentLabel } from "@/lib/admin/orders";
import { staffNames } from "@/lib/admin/staff-names";
import { getQuote } from "@/lib/checkout/server";
import type { Quote } from "@/lib/checkout/types";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkoutProgress, draftStatus, riskStatuses } from "../status";
import { ConvertForm, DraftCommentForm, DraftStatusForm, HeldActions } from "./draft-forms";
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
  items: { variant_id: string; quantity: number; landing?: string; pack?: string }[];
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
  /** The price breakdown the customer saw: when they submitted (held for review), or at the last change they typed. */
  quote: Quote | null;
  reviewed_at: string | null;
  handled_by: string | null;
};
type CommentRow = { id: string; body: string; author_id: string | null; created_at: string };

async function Draft({ params }: Pick<PageProps<"/admin/incomplete-orders/[id]">, "params">) {
  const ctx = await requirePermission("orders.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await createSupabaseServerClient();
  const { data: d } = await db
    .from("checkout_drafts")
    .select("*, orders(number)")
    .eq("id", id)
    .maybeSingle<DraftRow>()
    .throwOnError();
  if (!d) notFound();
  // Held, approved and rejected checkouts contain fraud-check details: not for staff who cannot view risk.
  if (riskStatuses.includes(d.status) && !canViewRisk(ctx)) forbidden();
  const submitted = d.held_at ? d.quote : null;
  const progress = checkoutProgress(d);
  const unfinished = d.status === "open" || d.status === "dismissed";
  const [quote, { data: commentRows }] = await Promise.all([
    d.items.length ? getQuote(d.items, d.district ?? "", d.area ?? "", d.coupon_code ?? undefined) : null,
    // Empty until the comments migration is applied; the older staff note still shows.
    db
      .from("checkout_draft_comments")
      .select("id, body, author_id, created_at")
      .eq("draft_id", d.id)
      .order("created_at")
      .returns<CommentRow[]>(),
  ]);
  const comments = commentRows ?? [];
  const names = await staffNames([...comments.map((c) => c.author_id), d.reviewed_at ? d.handled_by : null]);
  const totalChanged =
    d.status === "held" && d.expected_total != null && quote != null && quote.total !== d.expected_total;
  const [label, tone] = draftStatus[d.status];
  const canWrite = can(ctx, "orders.write");
  // Keys that start with "_" are for the system (the browser's one-order limit), not where the customer came from.
  const source = Object.entries(d.attribution ?? {}).filter(([k]) => !k.startsWith("_"));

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
            {totalChanged ? (
              <p role="status" className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
                Prices changed since this was submitted. The customer agreed to {formatBDT(d.expected_total!)}; today it
                would be {formatBDT(quote!.total)}.
              </p>
            ) : null}
            {canWrite && d.status === "held" ? <HeldActions id={d.id} /> : null}
          </section>
        ) : null}
        <section className="rounded-lg border bg-card p-4 text-sm">
          <h2 className="mb-2 font-medium">{d.held_at ? "Submitted details" : "What the customer filled in"}</h2>
          {unfinished ? (
            <p className="mb-3 rounded-md bg-secondary p-3">
              {progress.done} of {progress.total} details given.{" "}
              {progress.missing.length ? (
                <strong className="text-destructive">Missing: {progress.missing.join(", ")}.</strong>
              ) : (
                "Only the order button wasn’t pressed."
              )}
            </p>
          ) : null}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            {[
              ["Name", d.customer_name],
              ["Phone", d.phone],
              ["Address", d.address_line],
              ["Area", [...new Set([d.area, d.district, d.division])].filter(Boolean).join(", ")],
              ["Delivery note", d.note],
              ...(d.held_at
                ? [
                    ["Payment", d.payment_method ? (paymentLabel[d.payment_method] ?? d.payment_method) : null],
                    ["Coupon", d.coupon_code],
                    ["Submitted", d.held_at ? bnDateTime(d.held_at) : null],
                    ["Total agreed by the customer", d.expected_total != null ? formatBDT(d.expected_total) : null],
                    [
                      "Reviewed",
                      d.reviewed_at
                        ? `${bnDateTime(d.reviewed_at)}${d.handled_by ? ` by ${names.get(d.handled_by) ?? "staff"}` : ""}`
                        : null,
                    ],
                  ]
                : []),
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd>
                  {v ||
                    (unfinished && k !== "Delivery note" ? <span className="text-destructive">Not given</span> : "–")}
                </dd>
              </div>
            ))}
          </dl>
        </section>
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
      <aside aria-label="Order details" className="space-y-4">
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-1 font-medium">{submitted ? "What the customer submitted" : "What was in the cart"}</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            {submitted
              ? "Products, prices and delivery charge exactly as they were when the customer pressed the order button."
              : "Prices are today's prices."}
          </p>
          {(submitted ?? quote) ? (
            <OrderSummary quote={(submitted ?? quote)!} />
          ) : (
            <p className="text-sm text-muted-foreground">No products.</p>
          )}
        </section>
        {canWrite && (d.staff_note || d.status === "open" || d.status === "dismissed") ? (
          <section className="rounded-lg border bg-card p-4">
            <DraftStatusForm id={d.id} status={d.status} staffNote={d.staff_note ?? ""} />
          </section>
        ) : null}
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-medium">Comments (internal, customers never see these)</h2>
          {canWrite ? <DraftCommentForm id={d.id} /> : null}
          {comments.length ? (
            <ul className="mt-4 space-y-3 text-sm">
              {comments.map((c) => (
                <li key={c.id} className="rounded-md bg-secondary p-3">
                  <p className="break-words whitespace-pre-line">{c.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {c.author_id ? (names.get(c.author_id) ?? "Admin") : "Former staff"} · {bnDateTime(c.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No comments yet.</p>
          )}
        </section>
        {source.length ? (
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-2 font-medium">Source</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {source.map(([k, v]) => (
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
