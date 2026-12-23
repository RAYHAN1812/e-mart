import type { Metadata } from "next";
import { Suspense } from "react";
import { HeroSlider } from "@/components/store/hero-slider";
import { HomePage } from "@/components/store/home-page";
import { PopupPicture } from "@/components/store/promo-popup";
import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { UiTextBoundary } from "@/components/ui-text-boundary";
import { requirePermission } from "@/lib/auth/session";
import { getCategories } from "@/lib/catalog/queries";
import { liveHome, storedHome } from "@/lib/content/home-store";
import type { Banner } from "@/lib/content/queries";
import { slidesOf } from "@/lib/content/slides";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PreviewShield } from "./preview-shield";

export const metadata: Metadata = { title: "Home page preview" };

export default function PreviewPage() {
  return (
    <Suspense fallback={null}>
      <Preview />
    </Suspense>
  );
}

/** The saved draft with the shop around it, shown in the preview window of admin Content. */
async function Preview() {
  await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  const [draft, categories] = await Promise.all([storedHome(db), getCategories()]);
  const { banners, sections } = draft?.data ?? (await liveHome(db));
  const now = new Date();
  // One that is yet to start is shown as well: the preview is there to check it before that day.
  const shown = banners.filter((b) => b.is_active && (!b.ends_at || new Date(b.ends_at) > now)) as Banner[];
  const at = (place: string) => shown.filter((b) => (b as Banner & { placement: string }).placement === place);
  const [popup] = await slidesOf(at("popup").slice(0, 1));
  const byCategory = await Promise.all(
    at("category").map(async (b) => ({
      id: b.id,
      name: categories.find((c) => c.id === b.category_id)?.name ?? "every category",
      slides: await slidesOf([b]),
    })),
  );
  return (
    <PreviewShield>
      <div className="theme-store flex min-h-dvh flex-col bg-surface">
        <SiteHeader announcements={at("promo_strip")} />
        <main id="main" className="flex-1">
          <UiTextBoundary>
            <HomePage draft={{ sections: sections.filter((s) => s.is_active), hero: at("hero") }} />
          </UiTextBoundary>
        </main>
        <SiteFooter />
        {byCategory.map((c) => (
          <Elsewhere key={c.id} title={`On the page of ${c.name}`}>
            <HeroSlider slides={c.slides} slim className="rounded-lg" />
          </Elsewhere>
        ))}
        {popup ? (
          <Elsewhere title="Popup, a few seconds after a visitor arrives">
            <PopupPicture popup={popup} />
          </Elsewhere>
        ) : null}
      </div>
    </PreviewShield>
  );
}

function Elsewhere({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t-4 border-dashed bg-background p-4 sm:p-6">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}
