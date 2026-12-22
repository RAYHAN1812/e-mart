import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type { SettingRow } from "@/lib/settings/versions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppearancePanel, CheckoutPanel, FraudPanel, GeneralPanel, SeoPanel } from "./form-panels";
import { SettingsNav } from "./nav";
import { BackupPanel, CouriersPanel, NotificationsPanel, PerformancePanel, SecurityPanel } from "./status-panels";
import { SETTINGS_TABS, tabOf } from "./tabs";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-xl font-semibold">Settings</h1>
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/settings">, "searchParams">) {
  const ctx = await requirePermission("settings.read");
  const active = tabOf((await searchParams).tab);
  const readOnly = !can(ctx, "settings.write");
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("settings").select("key, value, updated_at");
  if (error) throw new Error("Settings could not be loaded.");
  const rows = (data ?? []) as SettingRow[];
  const tab = SETTINGS_TABS.find((t) => t.id === active)!;
  const props = { rows, readOnly, ctx };
  return (
    <div className="gap-6 space-y-4 lg:flex lg:space-y-0">
      <SettingsNav active={active} />
      {/* A new key per section: a form's unsaved state never carries over to another section. */}
      <div key={active} className="min-w-0 flex-1 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{tab.label}</h2>
          <p className="text-sm text-muted-foreground">{tab.hint}</p>
        </div>
        {readOnly ? (
          <p className="rounded-md bg-secondary p-3 text-sm">
            You can view settings. Ask an administrator to change them.
          </p>
        ) : null}
        {active === "general" ? <GeneralPanel {...props} /> : null}
        {active === "appearance" ? <AppearancePanel {...props} /> : null}
        {active === "checkout" ? <CheckoutPanel {...props} /> : null}
        {active === "fraud" ? <FraudPanel {...props} /> : null}
        {active === "couriers" ? <CouriersPanel {...props} /> : null}
        {active === "seo" ? <SeoPanel {...props} /> : null}
        {active === "notifications" ? <NotificationsPanel {...props} /> : null}
        {active === "security" ? <SecurityPanel {...props} /> : null}
        {active === "performance" ? <PerformancePanel {...props} /> : null}
        {active === "backup" ? <BackupPanel {...props} /> : null}
      </div>
    </div>
  );
}
