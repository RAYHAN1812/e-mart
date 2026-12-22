import { Suspense } from "react";
import { UiTextBoundary } from "@/components/ui-text-boundary";
import { AttributionCapture } from "@/components/checkout/attribution-capture";
import { OrdersPausedNotice } from "@/components/store/orders-paused-notice";
import { Toaster } from "@/components/store/toaster";
import { Tracking } from "@/components/tracking/tracking-boundary";

/**
 * Landing pages for ads: each landing page renders its own topper bar, header,
 * color theme, and footer so campaigns stay completely customizable.
 */
export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-store flex min-h-dvh flex-col">
      <Suspense fallback={null}>
        <Tracking />
      </Suspense>
      <Suspense fallback={null}>
        <OrdersPausedNotice />
      </Suspense>
      <main id="main" className="flex-1">
        <UiTextBoundary>{children}</UiTextBoundary>
      </main>
      <Toaster />
      <AttributionCapture />
    </div>
  );
}
