import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClearLink } from "@/components/admin/clear-link";
import { Pagination } from "@/components/store/pagination";
import { whatsappLink } from "@/lib/whatsapp";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { areaLabel, districtLabel } from "@/lib/bd-locations";
import { bnDateTime, bnNum } from "@/lib/bn";
import { getBrand } from "@/lib/brand/get-brand";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UNFINISHED_DAYS } from "@/lib/checkout/retention";
import type { Quote } from "@/lib/checkout/types";
import { checkoutProgress, draftStatus, riskStatuses } from "./status";
import { RowActions } from "./row-actions";
import { can, canViewRisk } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Incomplete orders" };
const PER = 30;

export default function IncompleteOrdersPage({ searchParams }: PageProps<"/admin/incomplete-orders">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Incomplete orders</h1>
        <p className="text-sm text-muted-foreground">
          Checkouts held for review, and people who entered details but didn’t press the order button. Call them to
          complete the order. Nothing here is a confirmed order. Unfinished ones are deleted {UNFINISHED_DAYS} days
          after their last change.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  customer_name: string | null;
  phone: string | null;
  district: string | null;
  area: string | null;
  address_line: string | null;
  items: { quantity: number }[];
  subtotal: number;
  /** The products and amounts the customer last saw. Not on checkouts saved before this was kept. */
  quote: Pick<Quote, "lines" | "delivery_fee" | "total" | "zone"> | null;
  source: string;
  status: keyof typeof draftStatus;
  updated_at: string;
};

async function Content({ searchParams }: Pick<PageProps<"/admin/incomplete-orders">, "searchParams">) {
  const ctx = await requirePermission("orders.read");
  const canWrite = can(ctx, "orders.write");
  // Held, approved and rejected checkouts carry fraud-check details, so only staff who can view risk see them.
  const seeRisk = canViewRisk(ctx);
  const allowed = Object.keys(draftStatus).filter((k) => seeRisk || !riskStatuses.includes(k));
  const sp = await searchParams;
  const storeName = (await getBrand()).name;
  const db = await createSupabaseServerClient();
  // Held checkouts need a decision, so they come first whenever any are waiting.
  const { count: heldCount } = seeRisk
    ? await db.from("checkout_drafts").select("id", { count: "exact", head: true }).eq("status", "held")
    : { count: 0 };
  const status =
    typeof sp.status === "string" && allowed.includes(sp.status) ? sp.status : (heldCount ?? 0) > 0 ? "held" : "open";
  const q =
    typeof sp.q === "string"
      ? sp.q
          .trim()
          .slice(0, 40)
          .replace(/[%,()]/g, "")
      : "";
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  let query = db
    .from("checkout_drafts")
    .select(
      "id, customer_name, phone, district, area, address_line, items, subtotal, quote, source, status, updated_at",
      {
        count: "exact",
      },
    )
    .eq("status", status)
    .order("updated_at", { ascending: false })
    .range((page - 1) * PER, page * PER - 1);
  if (q) query = /^\+?\d{3,}$/.test(q) ? query.ilike("phone", `%${q}%`) : query.ilike("customer_name", `%${q}%`);
  const { data: rows, count } = await query.returns<Row[]>().throwOnError();

  return (
    <>
      <form
        key={`${q} ${status}`}
        className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3 text-sm"
        role="search"
      >
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Search</span>
          <input
            name="q"
            defaultValue={q}
            placeholder="Name or phone"
            className="h-9 w-56 rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Status</span>
          <select name="status" defaultValue={status} className="h-9 rounded-md border border-input bg-background px-2">
            {Object.entries(draftStatus)
              .filter(([k]) => allowed.includes(k))
              .map(([k, [l]]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md bg-primary px-4 text-primary-foreground">
          Go
        </button>
        <ClearLink href={`/admin/incomplete-orders?status=${status}`} show={!!q} />
      </form>
      <div
        role="region"
        aria-label="Incomplete orders"
        tabIndex={0}
        className="overflow-x-auto rounded-lg border bg-card"
      >
        <table className="w-full min-w-[960px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-normal">Customer</th>
              <th className="px-4 py-2.5 font-normal">Address</th>
              <th className="px-4 py-2.5 font-normal">Products</th>
              <th className="px-4 py-2.5 text-right font-normal">Amount</th>
              <th className="px-4 py-2.5 font-normal">Source</th>
              <th className="px-4 py-2.5 font-normal">Last updated</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-secondary/60">
                <td className="px-4 py-2">
                  <Link
                    href={`/admin/incomplete-orders/${r.id}`}
                    className="inline-block py-1.5 font-medium hover:underline"
                  >
                    {r.customer_name || "No name given"}
                  </Link>
                  {r.phone ? (
                    <a href={`tel:${r.phone}`} className="block py-1 text-xs text-primary hover:underline">
                      {r.phone}
                    </a>
                  ) : (
                    <span className="block text-xs text-muted-foreground">No phone given</span>
                  )}
                  {r.phone &&
                  whatsappLink(
                    r.phone,
                    `Assalamu alaikum${r.customer_name ? `, ${r.customer_name}` : ""}. You started an order at ${storeName}. Can we help you complete it?`,
                  ) ? (
                    <a
                      href={whatsappLink(
                        r.phone,
                        `Assalamu alaikum${r.customer_name ? `, ${r.customer_name}` : ""}. You started an order at ${storeName}. Can we help you complete it?`,
                      )!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block py-1 text-xs text-primary hover:underline"
                    >
                      WhatsApp follow-up
                    </a>
                  ) : null}
                  {r.status === "open" || r.status === "dismissed" ? <Progress row={r} /> : null}
                  <div className="mt-2">
                    <RowActions id={r.id} canWrite={canWrite} status={r.status} />
                  </div>
                </td>
                <td className="max-w-64 px-4 py-2 text-muted-foreground">
                  <span className="line-clamp-2">
                    {[
                      ...new Set([
                        r.address_line,
                        r.area && r.district ? areaLabel(r.district, r.area) : r.area,
                        r.district ? districtLabel(r.district) : null,
                      ]),
                    ]
                      .filter(Boolean)
                      .join(", ") || "–"}
                  </span>
                </td>
                <td className="max-w-72 px-4 py-2">
                  {r.quote?.lines.length ? (
                    <ul className="space-y-1">
                      {r.quote.lines.map((l) => (
                        <li key={l.variant_id}>
                          <span className="line-clamp-2">
                            {l.name}
                            {l.variant_title && l.variant_title !== "Default" ? ` (${l.variant_title})` : ""}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {bnNum(l.quantity)} × {formatBDT(l.unit_price)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : r.items.length ? (
                    `${bnNum(r.items.reduce((n, i) => n + i.quantity, 0))} pcs`
                  ) : (
                    <span className="text-muted-foreground">No product</span>
                  )}
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">
                  {r.quote?.zone ? (
                    <>
                      <span className="font-medium">{formatBDT(r.quote.total)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {r.quote.delivery_fee ? `incl. delivery ${formatBDT(r.quote.delivery_fee)}` : "free delivery"}
                      </span>
                    </>
                  ) : (
                    formatBDT(r.subtotal)
                  )}
                </td>
                <td className="px-4 py-2">
                  <Badge tone="neutral">
                    {r.source.startsWith("landing:")
                      ? `Landing: ${r.source.slice(8)}`
                      : r.source === "buy_now"
                        ? "Order button"
                        : "Checkout"}
                  </Badge>
                </td>
                <td className="px-4 py-2 text-muted-foreground">{bnDateTime(r.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No incomplete orders with this status.</p>
        ) : null}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Total {bnNum(count ?? 0)}</span>
        <Pagination page={page} total={count ?? 0} perPage={PER} basePath="/admin/incomplete-orders" params={sp} />
      </div>
    </>
  );
}

function Progress({ row }: { row: Row }) {
  const p = checkoutProgress(row);
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {p.done} of {p.total} details given
      {p.missing.length ? (
        <span className="block font-medium text-destructive">Missing: {p.missing.join(", ")}</span>
      ) : (
        <span className="block">Only the order button wasn’t pressed</span>
      )}
    </p>
  );
}
