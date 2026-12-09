import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EditToggle } from "../categories/forms";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CouponForm, type CouponRow } from "./coupon-form";

export const metadata: Metadata = { title: "কুপন" };

export default function CouponsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-xl font-semibold">কুপন</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

function describe(c: CouponRow) {
  const off =
    c.kind === "percent"
      ? `${c.value}% off${c.max_discount ? `, up to ${formatBDT(c.max_discount)}` : ""}`
      : c.kind === "fixed"
        ? `${formatBDT(c.value)} off`
        : "ফ্রি ডেলিভারি";
  return [
    off,
    c.min_subtotal ? `on orders over ${formatBDT(c.min_subtotal)}` : null,
    c.first_order_only ? "first order only" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

async function Content() {
  const ctx = await requirePermission("marketing.read");
  const db = await createSupabaseServerClient();
  const [{ data }, { data: cats }] = await Promise.all([
    db.from("coupons").select("*").order("created_at", { ascending: false }),
    db.from("categories").select("id, name").order("name"),
  ]);
  const rows = (data ?? []) as CouponRow[];
  const write = can(ctx, "marketing.write");
  const now = new Date().toISOString();
  const state = (c: CouponRow) =>
    !c.is_active
      ? ["বন্ধ", "neutral"]
      : c.ends_at && c.ends_at < now
        ? ["শেষ হয়েছে", "neutral"]
        : c.starts_at && c.starts_at > now
          ? ["নির্ধারিত", "info"]
          : c.usage_limit && c.used_count >= c.usage_limit
            ? ["শেষ হয়ে গেছে", "warning"]
            : ["চালু আছে", "success"];
  return (
    <>
      {write ? (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">নতুন কুপন</h2>
          <CouponForm categories={cats ?? []} />
        </section>
      ) : null}
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map((c) => {
          const [label, tone] = state(c);
          return (
            <li key={c.id} className="p-4 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono font-medium">{c.code}</span>
                <Badge tone={tone as "success"}>{label}</Badge>
                <span>{describe(c)}</span>
                <span className="ml-auto text-muted-foreground">
                  ব্যবহার {c.used_count}
                  {c.usage_limit ? ` of ${c.usage_limit}` : ""}
                </span>
              </div>
              {c.description ? <p className="mt-1 text-muted-foreground">{c.description}</p> : null}
              {write ? (
                <EditToggle label="সম্পাদনা">
                  <CouponForm coupon={c} categories={cats ?? []} />
                </EditToggle>
              ) : null}
            </li>
          );
        })}
        {rows.length === 0 ? (
          <li className="p-8 text-center text-sm text-muted-foreground">এখনো কোনো কুপন নেই।</li>
        ) : null}
      </ul>
    </>
  );
}
