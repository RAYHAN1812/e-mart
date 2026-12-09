import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { mergeBrand } from "@/lib/brand/get-brand";
import { integrationStatus } from "@/lib/integrations";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BrandForm, NotificationsForm, PaymentsForm, ZonesForm } from "./forms";

export const metadata: Metadata = { title: "সেটিংস" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-xl font-semibold">সেটিংস</h1>
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium">{title}</h2>
      {hint ? <p className="mt-0.5 mb-3 text-xs text-muted-foreground">{hint}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

async function Content() {
  const ctx = await requirePermission("settings.read");
  const readOnly = !can(ctx, "settings.write");
  const db = await createSupabaseServerClient();
  const [{ data: settings }, { data: zones }] = await Promise.all([
    db.from("settings").select("key, value"),
    db
      .from("delivery_zones")
      .select("id, name, base_fee, free_shipping_threshold, min_days, max_days, is_default, is_active")
      .order("position"),
  ]);
  const get = <T,>(k: string, d: T) => ((settings ?? []).find((s) => s.key === k)?.value as T) ?? d;
  const status = integrationStatus();
  const rules = get("checkout.rules", { max_cod_total: 5_000_000 } as { max_cod_total: number });
  return (
    <>
      {readOnly ? (
        <p className="rounded-md bg-secondary p-3 text-sm">আপনি সেটিংস দেখতে পারবেন। বদলাতে অ্যাডমিনিস্ট্রেটরকে বলুন।</p>
      ) : null}
      <Card title="দোকানের তথ্য" hint="হেডার, ফুটার, ইমেইল, ইনভয়েস ও সার্চ ফলাফলে দেখাবে।">
        <BrandForm brand={mergeBrand(get("brand", null))} readOnly={readOnly} />
      </Card>
      <Card
        title="ডেলিভারি চার্জ"
        hint="জেলা ও এলাকা দেখে ডেলিভারি জোন ঠিক হয়। ছাড়ের পরের মোটের ওপর ফ্রি ডেলিভারি ধরা হয়।"
      >
        <ZonesForm zones={zones ?? []} readOnly={readOnly} />
      </Card>
      <Card title="পেমেন্ট ও চেকআউট">
        <PaymentsForm
          methods={get("checkout.payment_methods", { cod: true })}
          ready={status.payments}
          tax={get("checkout.tax", { rate_bps: 0, inclusive: true })}
          maxCod={rules.max_cod_total}
          readOnly={readOnly}
        />
      </Card>
      <Card title="কুরিয়ার" hint="সার্ভারে কুরিয়ারের কী যোগ করলে অর্ডারের পাতা থেকেই বুক করা যাবে।">
        <ul className="space-y-1 text-sm">
          {(Object.entries(status.couriers) as [string, boolean][]).map(([k, ok]) => (
            <li key={k} className="flex gap-2">
              <span className="w-24 capitalize">{k === "redx" ? "RedX" : k}</span>
              <span className={ok ? "text-success" : "text-muted-foreground"}>
                {ok ? "কী যোগ করা আছে" : "API কী লাগবে"}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="স্টাফ নোটিফিকেশন" hint="একাধিক ঠিকানা কমা দিয়ে আলাদা করুন।">
        <NotificationsForm
          value={get("notifications.staff", { new_order_emails: [], low_stock_emails: [], daily_report_emails: [] })}
          readOnly={readOnly}
        />
      </Card>
    </>
  );
}
