import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { mergeBrand } from "@/lib/brand/get-brand";
import { integrationStatus } from "@/lib/integrations";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { mergeUiSettings } from "@/lib/ui-settings/schema";
import { parseContentDoc } from "@/lib/content/schema";
import { CONTENT_DRAFT_KEY, CONTENT_KEY } from "@/lib/content/slots";
import { ContentEditor } from "./content-editor";
import { fontClasses, optionalFonts } from "@/app/fonts";
import { parseTypography, TYPOGRAPHY_KEY } from "@/lib/typography/catalog";
import { TypographyForm } from "./typography-form";
import { GridForm } from "./grid-form";
import { UiSettingsForm } from "./ui-forms";
import { VerificationForm } from "./verification-form";
import { parseVerificationSettings } from "@/lib/checkout/verification-settings";
import { BrandForm, NotificationsForm, PaymentsForm, ZonesForm } from "./forms";
import { TrackingForm } from "./tracking-form";
import { resolveTrackingConfig } from "@/lib/tracking/config";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-xl font-semibold">Settings</h1>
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

function docOf(v: unknown) {
  const r = parseContentDoc(v);
  return r.ok ? r.doc : {};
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
        <p className="rounded-md bg-secondary p-3 text-sm">
          You can view settings. Ask an administrator to change them.
        </p>
      ) : null}
      <Card title="Store details" hint="Shown in the header, footer, emails, invoices and search results.">
        <BrandForm brand={mergeBrand(get("brand", null))} readOnly={readOnly} />
      </Card>
      <Card
        title="Storefront appearance and messages"
        hint="Product button colours, order and delivery messages, order confirmation wording and the top announcement bar."
      >
        <UiSettingsForm ui={mergeUiSettings(get("storefront.ui", null))} readOnly={readOnly} />
      </Card>
      <Card
        title="Product Card & Grid Customization"
        hint="Controls the product cards and grid on the All Products page for every product, old and new. Display only: prices, discounts and ordering are never changed."
      >
        <GridForm saved={mergeUiSettings(get("storefront.ui", null)).grid} readOnly={readOnly} />
      </Card>
      <Card
        title="Typography (Appearance)"
        hint="Choose the Bengali and English fonts for the whole website. Preview first, then save. Reset goes back to the original fonts."
      >
        <TypographyForm
          active={parseTypography(get(TYPOGRAPHY_KEY, null))}
          fontClassNames={fontClasses(Object.keys(optionalFonts))}
          readOnly={readOnly}
        />
      </Card>
      <Card
        title="Website text"
        hint="Edit customer-facing wording across the site. Save a draft, preview desktop and mobile, then publish. Empty boxes keep the normal text."
      >
        <ContentEditor
          live={docOf(get(CONTENT_KEY, null))}
          draft={settings?.some((x) => x.key === CONTENT_DRAFT_KEY) ? docOf(get(CONTENT_DRAFT_KEY, null)) : null}
          readOnly={readOnly}
        />
      </Card>
      <Card
        title="Delivery charges"
        hint="Areas are matched to zones by district and area. Free delivery applies after discounts."
      >
        <ZonesForm zones={zones ?? []} readOnly={readOnly} />
      </Card>
      <Card title="Payments and checkout">
        <PaymentsForm
          methods={get("checkout.payment_methods", { cod: true })}
          ready={status.payments}
          tax={get("checkout.tax", { rate_bps: 0, inclusive: true })}
          maxCod={rules.max_cod_total}
          readOnly={readOnly}
        />
      </Card>
      <Card
        title="Checkout verification"
        hint="Looks up the customer's delivery history when they order. Failing customers are saved as incomplete orders for you to review."
      >
        <VerificationForm value={parseVerificationSettings(get("checkout.verification", {}))} readOnly={readOnly} />
      </Card>
      <Card title="Couriers" hint="Courier booking arrives in the delivery integration phase.">
        <ul className="space-y-1 text-sm">
          {(Object.entries(status.couriers) as [string, boolean][]).map(([k, ok]) => (
            <li key={k} className="flex gap-2">
              <span className="w-24 capitalize">{k === "redx" ? "RedX" : k}</span>
              <span className={ok ? "text-success" : "text-muted-foreground"}>
                {ok ? "Credentials added" : "Needs API credentials"}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Staff notifications" hint="Separate several addresses with commas.">
        <NotificationsForm
          value={get("notifications.staff", { new_order_emails: [], low_stock_emails: [], daily_report_emails: [] })}
          readOnly={readOnly}
        />
      </Card>
      <Card
        title="Google Tag Manager and shopping events"
        hint="Connects the storefront to your Google Tag Manager container."
      >
        <TrackingForm
          value={resolveTrackingConfig(get("tracking.config", {}), process.env.NEXT_PUBLIC_GTM_ID)}
          saved={{
            gtmEnabled: get<{ gtmEnabled?: boolean }>("tracking.config", {}).gtmEnabled === true,
            gtmId: String(get<{ gtmId?: string }>("tracking.config", {}).gtmId ?? ""),
          }}
          readOnly={readOnly}
        />
      </Card>
    </>
  );
}
