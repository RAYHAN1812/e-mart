import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { fontClasses } from "@/app/fonts";
import { OrderSuccess } from "@/components/checkout/order-success";
import { DataLayerEvent } from "@/components/tracking/data-layer-event";
import { orderToken } from "@/lib/checkout/order-cookie";
import { getReceipt } from "@/lib/checkout/receipt";
import { getLandingPage } from "@/lib/landing/queries";
import { landingCheckoutCss, landingVars } from "@/lib/landing/section-style";
import { landingFontIds, landingTypographyCss } from "@/lib/landing/typography";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "অর্ডার সম্পন্ন হয়েছে", robots: { index: false, follow: false } };

/** Where every order ends. It is the one page that reports a sale to ads and analytics. */
export default function OrderSuccessPage({ params }: PageProps<"/order-success/[number]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Suspense
        fallback={
          <div className="min-h-dvh">
            <div className="h-96 animate-pulse rounded-lg bg-secondary" />
          </div>
        }
      >
        <Success params={params} />
      </Suspense>
    </div>
  );
}

async function Success({ params }: Pick<PageProps<"/order-success/[number]">, "params">) {
  const number = decodeURIComponent((await params).number);
  const token = await orderToken(number);
  const found = await getReceipt(number, token);
  // Another browser, or the same one a week later: the customer can still find the order with their phone number.
  if (!found) redirect(`/track-order?order=${encodeURIComponent(number)}`);
  const { order, receipt } = found;
  const slug = order.source?.startsWith("landing:") ? order.source.slice(8) : "";
  const cfg = slug ? (await getLandingPage(slug).catch(() => null))?.config : undefined;
  const box = (
    <OrderSuccess
      // The sale is sent by the server-rendered event below; the box only shows the order.
      placed={{ number: order.number, total: order.grand_total, receipt: { ...receipt, purchase: null } }}
      texts={cfg?.texts}
      shownName={cfg?.overrides.product_name || undefined}
    />
  );
  return (
    <>
      <h1 lang="bn" className="sr-only">
        অর্ডার {receipt.number}
      </h1>
      {receipt.purchase ? <DataLayerEvent event="purchase" persist token={token} {...receipt.purchase} /> : null}
      {cfg ? <LandingLook cfg={cfg}>{box}</LandingLook> : box}
    </>
  );
}

/** An order from a landing page keeps that page's colours, fonts and form look around its thank-you message. */
function LandingLook({
  cfg,
  children,
}: {
  cfg: NonNullable<Awaited<ReturnType<typeof getLandingPage>>>["config"];
  children: ReactNode;
}) {
  return (
    <div
      className={cn("lp-root", fontClasses(landingFontIds(cfg)))}
      style={{ ...landingVars(cfg.theme), color: cfg.theme.text_color } as CSSProperties}
    >
      <style>{`${landingTypographyCss(cfg.typography)}\n${landingCheckoutCss(cfg.checkout)}`}</style>
      <div className="lp-checkout rounded-xl bg-white p-1 text-foreground">{children}</div>
    </div>
  );
}
