import { Suspense } from "react";
import { MobileTabBar } from "@/components/store/mobile-tab-bar";
import { PromoPopup } from "@/components/store/promo-popup";
import { OrdersPausedNotice } from "@/components/store/orders-paused-notice";
import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { Toaster } from "@/components/store/toaster";
import { AnalyticsTracker } from "@/components/store/analytics-tracker";
import { Tracking } from "@/components/tracking/tracking-boundary";
import { AttributionCapture } from "@/components/checkout/attribution-capture";
import { UiTextBoundary } from "@/components/ui-text-boundary";
import { getBanners } from "@/lib/content/queries";
import { slidesOf } from "@/lib/content/slides";

/**
 * What the Tab key, a link or the checkout form jumps to must stop between the header that stays on the screen
 * (up to 121px high) and the phone's bottom menu, not behind them.
 */
const KEEP_IN_SIGHT = "html{scroll-padding:8rem 0 1.5rem}@media (max-width:767.98px){html{scroll-padding-bottom:5rem}}";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-store flex min-h-dvh flex-col bg-surface pb-16 md:pb-0">
      <style>{KEEP_IN_SIGHT}</style>
      <a
        href="#main"
        className="sr-only z-50 rounded bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <Suspense fallback={null}>
        <OrdersPausedNotice />
      </Suspense>
      <SiteHeader />
      <main id="main" className="flex-1">
        <UiTextBoundary>{children}</UiTextBoundary>
      </main>
      <SiteFooter />
      <MobileTabBar />
      <Toaster />
      <Popup />
      <Suspense fallback={null}>
        <Tracking />
      </Suspense>
      <AttributionCapture />
      <Suspense fallback={null}>
        <AnalyticsTracker />
      </Suspense>
    </div>
  );
}

async function Popup() {
  const [popup] = await slidesOf((await getBanners("popup")).slice(0, 1));
  return popup ? <PromoPopup popup={popup} /> : null;
}
