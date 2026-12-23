import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { EXPORT_LOG } from "@/lib/admin/export-log";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { SIGN_IN_LOG } from "@/lib/auth/sign-in-log";
import { MEDIA_LOG } from "@/lib/stored-media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit log" };

const tableLabel: Record<string, string> = {
  products: "Product",
  product_variants: "Variant",
  categories: "Category",
  orders: "Order",
  coupons: "Coupon",
  delivery_zones: "Delivery zone",
  refunds: "Refund",
  banners: "Banner",
  pages: "Page",
  campaigns: "Campaign",
  staff_members: "Staff",
  role_permissions: "Role permission",
  settings: "Setting",
  landing_pages: "Landing page",
  checkout_drafts: "Incomplete order",
  delivery_areas: "Delivery area",
  reviews: "Review",
  [SIGN_IN_LOG]: "Staff sign-in",
  [EXPORT_LOG]: "Order list",
  [MEDIA_LOG]: "Unused pictures",
};
const actionLabel = { INSERT: "created", UPDATE: "changed", DELETE: "deleted" } as const;
const hidden = new Set(["updated_at", "created_at", "search_vector", "cost_price", "tracking_token"]);

function changes(oldData: Record<string, unknown> | null, newData: Record<string, unknown> | null) {
  if (!oldData || !newData) return [];
  return Object.keys(newData).filter(
    (k) => !hidden.has(k) && JSON.stringify(oldData[k]) !== JSON.stringify(newData[k]),
  );
}
const name = (d: Record<string, unknown> | null) =>
  d ? String(d.name ?? d.number ?? d.code ?? d.title ?? d.key ?? d.slug ?? "") : "";

export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-xl font-semibold">Audit log</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Log = {
  id: number;
  actor_id: string | null;
  action: keyof typeof actionLabel;
  table_name: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
};

async function Content({ searchParams }: Pick<PageProps<"/admin/audit">, "searchParams">) {
  const ctx = await requirePermission("audit.read");
  const sp = await searchParams;
  const table = typeof sp.table === "string" && sp.table in tableLabel ? sp.table : null;
  const db = await createSupabaseServerClient();
  let q = db.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(150);
  if (table) q = q.eq("table_name", table);
  const [{ data }, staff] = await Promise.all([
    q.throwOnError(),
    can(ctx, "staff.manage") ? db.rpc("admin_staff_list") : Promise.resolve({ data: [] }),
  ]);
  const who = new Map(((staff.data ?? []) as { user_id: string; email: string }[]).map((s) => [s.user_id, s.email]));
  const rows = data as Log[];
  return (
    <>
      <nav aria-label="Filter by type" className="-mx-1 flex flex-wrap gap-1">
        {[null, ...Object.keys(tableLabel)].map((t) => (
          <Link
            key={t ?? "all"}
            href={t ? `/admin/audit?table=${t}` : "/admin/audit"}
            aria-current={table === t ? "page" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1 text-sm",
              table === t ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
            )}
          >
            {t ? tableLabel[t] : "Everything"}
          </Link>
        ))}
      </nav>
      <ul className="divide-y rounded-lg border bg-card text-sm">
        {rows.map((r) => {
          const changed = r.action === "UPDATE" ? changes(r.old_data, r.new_data) : [];
          return (
            <li key={r.id} className="flex flex-wrap gap-x-4 gap-y-0.5 px-4 py-2.5">
              <span className="w-36 shrink-0 text-muted-foreground">
                {new Date(r.created_at).toLocaleString("en-GB", {
                  day: "numeric",
                  month: "short",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: "Asia/Dhaka",
                })}
              </span>
              <span className="w-52 shrink-0 truncate">
                {r.actor_id ? (who.get(r.actor_id) ?? `Staff ${r.actor_id.slice(0, 8)}`) : "System"}
              </span>
              <span>
                {tableLabel[r.table_name] ?? r.table_name}{" "}
                <span className="font-medium">{name(r.new_data ?? r.old_data)}</span>{" "}
                {typeof r.new_data?.outcome === "string" ? r.new_data.outcome : actionLabel[r.action]}
                {changed.length ? (
                  <span className="text-muted-foreground">
                    : {changed.slice(0, 6).join(", ")}
                    {changed.length > 6 ? ` and ${changed.length - 6} more` : ""}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
        {rows.length === 0 ? <li className="p-8 text-center text-muted-foreground">Nothing recorded yet.</li> : null}
      </ul>
    </>
  );
}
