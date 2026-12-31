import { fontClasses, optionalFonts } from "@/app/fonts";
import type { Brand } from "@/config/brand";
import { canViewRisk } from "@/lib/auth/permissions";
import { mergeBrand } from "@/lib/brand/get-brand";
import { parseVerificationSettings, VERIFICATION_KEY } from "@/lib/checkout/verification-settings";
import { getNavigation } from "@/lib/content/queries";
import { parseContentDoc } from "@/lib/content/schema";
import { CONTENT_DRAFT_KEY, CONTENT_KEY } from "@/lib/content/slots";
import { steadfastConfigured } from "@/lib/couriers/steadfast";
import { integrationStatus } from "@/lib/integrations";
import { versionsOf } from "@/lib/settings/versions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveTrackingConfig, TRACKING_KEY } from "@/lib/tracking/config";
import { parseTypography, TYPOGRAPHY_KEY } from "@/lib/typography/catalog";
import { mergeUiSettings, UI_SETTINGS_KEY } from "@/lib/ui-settings/schema";
import { ColoursForm, FooterForm, HeaderForm } from "./appearance-forms";
import { ContentEditor } from "./content-editor";
import { CustomerMemoryForm, GeneralForm, PaymentsForm, SeoForm, ZonesForm } from "./forms";
import { GridForm } from "./grid-form";
import { Badge, Card, Facts, More, valueOf, type PanelProps } from "./panel-parts";
import { QuickAction } from "./quick-action";
import { TrackingForm } from "./tracking-form";
import { TypographyForm } from "./typography-form";
import { LookForm, MessagesForm } from "./ui-forms";
import { VerificationForm } from "./verification-form";

const brandOf = (rows: PanelProps["rows"]) => ({
  brand: mergeBrand(valueOf<Partial<Brand> | null>(rows, "brand", null)),
  versions: versionsOf(rows, "brand"),
});
const uiOf = (rows: PanelProps["rows"]) => ({
  ui: mergeUiSettings(valueOf(rows, UI_SETTINGS_KEY, null)),
  versions: versionsOf(rows, UI_SETTINGS_KEY),
});
function docOf(v: unknown) {
  const r = parseContentDoc(v);
  return r.ok ? r.doc : {};
}

export function GeneralPanel({ rows, readOnly }: PanelProps) {
  return (
    <>
      <Card title="Store details" hint="Shown in the header, footer, invoices and search results.">
        <GeneralForm {...brandOf(rows)} readOnly={readOnly} />
      </Card>
      <Card title="Region" hint="Fixed for this shop. Prices, reports and order times are built on these.">
        <Facts
          items={[
            ["Currency", "Bangladeshi taka (BDT, ৳)"],
            ["Time zone", "Asia/Dhaka (UTC+6)"],
            ["Language", "English pages, with Bangla order buttons, checkout and product details"],
          ]}
        />
      </Card>
    </>
  );
}

export async function AppearancePanel({ rows, readOnly }: PanelProps) {
  const { ui, versions } = uiOf(rows);
  const { brand } = brandOf(rows);
  const look = { ui, brand, readOnly };
  const navLinks = (await getNavigation()).filter((n) => n.menu === "header").map(({ label, url }) => ({ label, url }));
  return (
    <>
      <Card title="Colours" hint="Used on every page of the shop. Pick a colour, look at the preview, then save.">
        <ColoursForm {...brandOf(rows)} readOnly={readOnly} />
      </Card>
      <Card title="Header" hint="The logo row, search box and menu at the top of every page.">
        <HeaderForm {...look} versions={versions} navLinks={navLinks} />
      </Card>
      <Card title="Footer" hint="The bottom of every page.">
        <FooterForm {...look} versions={versionsOf(rows, UI_SETTINGS_KEY, "brand")} />
      </Card>
      <Card title="Product buttons and announcement bar">
        <LookForm ui={ui} versions={versions} readOnly={readOnly} colors={brand.colors} hotline={brand.contact.phone} />
      </Card>
      <Card
        title="Product Card & Grid Customization"
        hint="Controls the product cards and grid on the All Products page for every product, old and new. Display only: prices, discounts and ordering are never changed."
      >
        <GridForm saved={ui.grid} versions={versions} readOnly={readOnly} colors={brandOf(rows).brand.colors} />
      </Card>
      <Card
        title="Fonts and text"
        hint="Fonts for the whole website, and the size, weight, spacing and colour of each kind of text. Reset goes back to the original look."
      >
        <TypographyForm
          active={parseTypography(valueOf(rows, TYPOGRAPHY_KEY, null))}
          fontClassNames={fontClasses(Object.keys(optionalFonts))}
          versions={versionsOf(rows, TYPOGRAPHY_KEY)}
          readOnly={readOnly}
        />
      </Card>
      <Card
        title="Website text"
        hint="Edit customer-facing wording across the site. Save a draft, preview desktop and mobile, then publish. An empty box shows nothing."
      >
        <ContentEditor
          live={docOf(valueOf(rows, CONTENT_KEY, null))}
          draft={rows.some((x) => x.key === CONTENT_DRAFT_KEY) ? docOf(valueOf(rows, CONTENT_DRAFT_KEY, null)) : null}
          versions={versionsOf(rows, CONTENT_KEY, CONTENT_DRAFT_KEY)}
          readOnly={readOnly}
        />
      </Card>
      <Card title="Edited on their own pages">
        <ul className="space-y-2">
          <li>
            <More href="/admin/content">Homepage banners and sections</More>
          </li>
          <li>
            <More href="/admin/landing-pages">Landing pages</More>
          </li>
        </ul>
      </Card>
    </>
  );
}

export async function CheckoutPanel({ rows, readOnly }: PanelProps) {
  const db = await createSupabaseServerClient();
  const { data: zones } = await db
    .from("delivery_zones")
    .select("id, name, base_fee, free_shipping_threshold, min_days, max_days, is_default, is_active, updated_at")
    .order("position");
  return (
    <>
      <Card
        title="Delivery charges"
        hint="Customers choose inside or outside Dhaka when they order. A charge of 0 shows as free (ফ্রি). Untick an area to stop delivering there. The name is what customers see; the two standard names show in Bangla. Areas are matched to zones by district and area. Free delivery applies after discounts. Products can add their own charge or free-delivery offer."
      >
        <ZonesForm zones={zones ?? []} readOnly={readOnly} />
      </Card>
      <Card title="Payments and tax">
        <PaymentsForm
          methods={valueOf<Record<string, boolean>>(rows, "checkout.payment_methods", { cod: true })}
          ready={integrationStatus().payments}
          tax={valueOf(rows, "checkout.tax", { rate_bps: 0, inclusive: true })}
          maxCod={valueOf(rows, "checkout.rules", { max_cod_total: 5_000_000 }).max_cod_total}
          versions={versionsOf(rows, "checkout.payment_methods", "checkout.tax", "checkout.rules")}
          readOnly={readOnly}
        />
      </Card>
      <Card title="Order and delivery messages">
        <MessagesForm {...uiOf(rows)} readOnly={readOnly} />
      </Card>
      <Card title="Returning customers">
        <CustomerMemoryForm {...brandOf(rows)} readOnly={readOnly} />
      </Card>
      <Card title="Order processing" hint="Fixed rules that protect the shop.">
        <Facts
          items={[
            ["Orders from one device", "One in 24 hours"],
            ["Totals, stock and coupons", "Calculated in the database, never in the browser"],
          ]}
        />
      </Card>
    </>
  );
}

export async function FraudPanel({ rows, readOnly, ctx }: PanelProps) {
  const value = parseVerificationSettings(valueOf(rows, VERIFICATION_KEY, {}));
  return (
    <>
      <Card
        title="Automatic check at checkout"
        hint="Looks up the customer's delivery history when they order. The result is advice: nobody is rejected automatically. Customers who fail your rules are saved as incomplete orders for you to decide."
      >
        <VerificationForm value={value} versions={versionsOf(rows, VERIFICATION_KEY)} readOnly={readOnly} />
      </Card>
      <Card title="Providers" hint="Keys are kept on the server and are never shown here.">
        <Facts
          items={[
            [
              "Steadfast",
              <Badge key="s" tone={steadfastConfigured() ? "good" : "bad"}>
                {steadfastConfigured() ? "Key added" : "No key on the server"}
              </Badge>,
            ],
            [
              "FraudChecker",
              <Badge key="f" tone={process.env.FRAUDCHECKER_API_KEY?.trim() ? "good" : "bad"}>
                {process.env.FRAUDCHECKER_API_KEY?.trim() ? "Key added" : "No key on the server"}
              </Badge>,
            ],
            ["Who can see results", "Super Admin, Administrator and Order Manager"],
          ]}
        />
      </Card>
      {canViewRisk(ctx) ? <FraudCounts /> : null}
    </>
  );
}

async function FraudCounts() {
  const db = await createSupabaseServerClient();
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const drafts = (status: string) =>
    db
      .from("checkout_drafts")
      .select("id", { count: "exact", head: true })
      .eq("status", status)
      .gte("held_at", since.toISOString());
  const [passed, held, approved, rejected] = await Promise.all([
    db
      .from("order_verifications")
      .select("order_id", { count: "exact", head: true })
      .gte("created_at", since.toISOString()),
    drafts("held"),
    drafts("approved"),
    drafts("rejected"),
  ]);
  const n = (r: { count: number | null; error: unknown }) => (r.error ? "Not available" : String(r.count ?? 0));
  return (
    <Card title="Last 30 days">
      <Facts
        items={[
          ["Orders with a saved check", n(passed)],
          ["Waiting for your review", n(held)],
          ["Approved by staff", n(approved)],
          ["Rejected by staff", n(rejected)],
        ]}
      />
      <p className="mt-3">
        <More href="/admin/incomplete-orders">Open incomplete orders</More>
      </p>
    </Card>
  );
}

export function SeoPanel({ rows, readOnly }: PanelProps) {
  const saved = valueOf<{ gtmEnabled?: boolean; gtmId?: string }>(rows, TRACKING_KEY, {});
  const tracking = resolveTrackingConfig(saved, process.env.NEXT_PUBLIC_GTM_ID);
  return (
    <>
      <Card title="Search results and shared links">
        <SeoForm {...brandOf(rows)} readOnly={readOnly} />
      </Card>
      <Card
        title="Google Tag Manager and shopping events"
        hint="Connects the storefront to your Google Tag Manager container."
      >
        <TrackingForm
          value={tracking}
          saved={{ gtmEnabled: saved.gtmEnabled === true, gtmId: String(saved.gtmId ?? "") }}
          versions={versionsOf(rows, TRACKING_KEY)}
          readOnly={readOnly}
        />
      </Card>
      <Card title="Is it working?" hint="What the shop uses now, and two ways to check it with Google.">
        <Facts
          items={[
            [
              "Tag Manager",
              tracking.gtmId ? <Badge tone="good">On: {tracking.gtmId}</Badge> : <Badge tone="neutral">Off</Badge>,
            ],
            [
              "Shopping events",
              !tracking.ecommerce ? (
                <Badge tone="neutral">Off</Badge>
              ) : tracking.gtmId ? (
                <Badge tone="good">On</Badge>
              ) : (
                <Badge tone="neutral">Waiting for Tag Manager</Badge>
              ),
            ],
          ]}
        />
        <div className="mt-4 space-y-4 text-sm">
          {tracking.source === "deployment" ? (
            <p>The id comes from the website&apos;s hosting settings. Save the form above to use your own.</p>
          ) : null}
          <QuickAction kind="checkTag" label="Ask Google about the container" />
          <p className="text-muted-foreground">
            To see the events as they happen, open{" "}
            <a
              href="https://tagassistant.google.com/"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline underline-offset-2"
            >
              Google Tag Assistant
            </a>
            , add the address of your shop and look at a product in the window that opens. Don&apos;t finish an order
            there unless you mean to: it would be a real order.
          </p>
        </div>
      </Card>
      <Card title="Consent and privacy">
        <p className="text-sm">
          Visitors are not asked about cookies: Tag Manager and advertising tags load on the first visit. Someone who
          declined before, presses Cookie settings or sends Do Not Track is not tracked by them, and their orders still
          appear in your own reports.
        </p>
      </Card>
    </>
  );
}
