"use client";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { type ReactNode, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LandingOrder } from "@/components/landing/landing-order";
import { LandingView } from "@/components/landing/landing-view";
import type { DeliveryFees } from "@/lib/checkout/types";
import type { ProductCardRow } from "@/lib/catalog/types";
import type { LandingConfig } from "@/lib/landing/config";
import type { LandingFormValue } from "@/lib/landing/form-value";
import { currentTimeMs, resolveLayout } from "@/lib/landing/layout";
import { alwaysFree, headlineVariant, landingFees, landingVariants } from "@/lib/landing/prices";
import { cn } from "@/lib/utils";
import { headlinePackPrice, shownPacks } from "@/lib/landing/packs";
import { previewBlockProducts, previewProduct, type PreviewProductDetail } from "../actions";

export type PreviewProduct = {
  id: string;
  name: string;
  slug: string;
  image_path: string | null;
  free_delivery_min_qty: number | null;
  variants: {
    id: string;
    title: string;
    price: number;
    compare_at_price: number | null;
    free_delivery: boolean;
    is_default?: boolean;
  }[];
};

/** Real screen sizes. The page is drawn at this size in its own frame and only scaled to fit the panel. */
const SCREENS = {
  mobile: { w: 390, h: 760, icon: Smartphone, label: "Mobile" },
  tablet: { w: 820, h: 1060, icon: Tablet, label: "Tablet" },
  desktop: { w: 1366, h: 900, icon: Monitor, label: "Desktop" },
} as const;

/** A same-page frame, so the page's screen-size rules follow the frame's width instead of the browser window's. */
function Frame({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  const [body, setBody] = useState<HTMLElement | null>(null);
  const attach = useCallback((frame: HTMLIFrameElement | null) => {
    if (!frame) return;
    const fill = () => {
      const doc = frame.contentDocument;
      if (!doc || doc.body.dataset.ready) return;
      doc.documentElement.lang = document.documentElement.lang;
      doc.documentElement.className = document.documentElement.className;
      for (const el of document.head.querySelectorAll("link[rel=stylesheet],style"))
        doc.head.append(doc.importNode(el, true));
      doc.body.className = "theme-store";
      doc.body.dataset.ready = "1";
      setBody(doc.body);
    };
    fill();
    // Some browsers replace the empty document once it has loaded.
    frame.addEventListener("load", fill);
  }, []);
  return (
    <>
      <iframe
        ref={attach}
        title="Live preview of the page"
        style={{ width: w, height: h }}
        className="block bg-white"
      />
      {body ? createPortal(children, body) : null}
    </>
  );
}

/** The same content with every start and end date removed, to see parts that are not running right now. */
const withoutDates = (c: LandingConfig): LandingConfig => ({
  ...c,
  campaign: { ...c.campaign, starts_at: "", ends_at: "" },
  layout: { sections: c.layout.sections.map((s) => ({ ...s, starts_at: "", ends_at: "" })) },
  banners: { items: c.banners.items.map((b) => ({ ...b, starts_at: "", ends_at: "" })) },
});

/** Draws the unsaved form with the same component visitors get, so what staff see is what will be published. */
export function LandingLivePreview({
  form,
  product,
  brandName,
  brandPhone,
  logo,
  fontClassName = "",
  fees,
}: {
  form: LandingFormValue;
  product: PreviewProduct | null;
  brandName: string;
  brandPhone?: string | null;
  logo: ReactNode;
  /** Font variable classes for every landing font, so a chosen font shows before saving. */
  fontClassName?: string;
  fees?: DeliveryFees;
}) {
  const [screen, setScreen] = useState<keyof typeof SCREENS>("mobile");
  const [everything, setEverything] = useState(false);
  const [now] = useState(currentTimeMs);
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setAvail(e!.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const { w, h } = SCREENS[screen];
  const scale = avail ? Math.min(1, avail / w) : 1;

  // Typing stays quick: the page catches up when the browser has time.
  const shown = useDeferredValue(form);
  const cfg = useMemo(() => (everything ? withoutDates(shown.config) : shown.config), [shown.config, everything]);

  const [detail, setDetail] = useState<PreviewProductDetail | null>(null);
  const productId = product?.id ?? "";
  useEffect(() => {
    if (!productId) return;
    let live = true;
    void previewProduct(productId).then((d) => live && setDetail(d));
    return () => {
      live = false;
    };
  }, [productId]);

  // Product blocks are read from the shop when their settings change, not on every key press.
  const wanted = JSON.stringify(
    resolveLayout(cfg)
      .filter((s) => s.type === "products" && s.enabled)
      .map((s) => ({
        id: s.id,
        spec: { product_source: s.product_source, product_limit: s.product_limit, product_ids: s.product_ids },
      })),
  );
  const [blocks, setBlocks] = useState<Record<string, ProductCardRow[]>>({});
  useEffect(() => {
    const list = JSON.parse(wanted) as { id: string; spec: Parameters<typeof previewBlockProducts>[0] }[];
    if (!list.length) return;
    let live = true;
    const t = setTimeout(async () => {
      const rows = await Promise.all(list.map((b) => previewBlockProducts(b.spec, productId)));
      if (live) setBlocks(Object.fromEntries(list.map((b, i) => [b.id, rows[i]!])));
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [wanted, productId]);

  const own = detail && detail.id === productId ? detail : null;
  const name = cfg.overrides.product_name || product?.name || "Product name";
  const variants = landingVariants(
    (product?.variants ?? []).map((v) => ({
      ...v,
      available: own?.available[v.id] ?? 1,
      options: v.free_delivery ? { _free_delivery: "1" } : null,
    })),
    cfg,
    now,
    name,
    undefined,
    undefined,
    alwaysFree(cfg.delivery) ? 1 : product?.free_delivery_min_qty,
  );
  const first = headlineVariant(variants);

  // Links and cart buttons do nothing here; opening questions and pictures works.
  const block = (e: React.MouseEvent) => {
    const el = e.target as Element;
    const link = el.closest?.("a");
    if (link?.getAttribute("href") === "#order") {
      link.ownerDocument.getElementById("order")?.scrollIntoView({ behavior: "smooth" });
    }
    if (link || el.closest?.("[data-section=products]")) {
      e.preventDefault();
      if (!link) e.stopPropagation();
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-secondary/40 px-3 py-2">
        <span className="text-xs font-semibold">Live preview</span>
        <div className="inline-flex rounded-md border bg-background p-0.5" role="group" aria-label="Preview screen">
          {(Object.keys(SCREENS) as (keyof typeof SCREENS)[]).map((k) => {
            const Icon = SCREENS[k].icon;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setScreen(k)}
                aria-pressed={screen === k}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium transition-colors",
                  screen === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {SCREENS[k].label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="bg-muted/50 p-3">
        <div ref={box} style={{ height: h * scale }}>
          <div
            className="overflow-hidden rounded-lg border border-black/15 shadow-md"
            style={{
              width: w,
              height: h,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              marginLeft: Math.max(0, (avail - w * scale) / 2),
            }}
          >
            <Frame w={w} h={h}>
              <div onClickCapture={block} data-preview-page="">
                <LandingView
                  data={{
                    ...shown,
                    headline: shown.headline || "Your landing page title",
                    // The editor keeps it in the rich text box; the older column would bring a deleted one back.
                    subheadline: null,
                    offer_ends_at: shown.offer_ends_at ? `${shown.offer_ends_at}:00+06:00` : null,
                    show_reviews: shown.show_reviews && cfg.sections.show_reviews,
                    config: cfg,
                  }}
                  product={{
                    name: product?.name ?? "Product name",
                    short_description: own?.short_description ?? null,
                    images:
                      own?.images ?? (product?.image_path ? [{ storage_path: product.image_path, alt: null }] : []),
                    rating_avg: own?.rating_avg ?? 0,
                    rating_count: own?.rating_count ?? 0,
                  }}
                  brandName={brandName}
                  logo={logo}
                  phone={brandPhone ?? ""}
                  now={now}
                  reviews={own?.reviews ?? []}
                  blocks={blocks}
                  headlinePrice={
                    headlinePackPrice(cfg.pricing, variants) ?? (first ? (first.sale_price ?? first.price) : null)
                  }
                  fontClassName={fontClassName}
                  order={
                    variants.length ? (
                      <LandingOrder
                        // Packages are chosen once when the form opens, so a change to them starts it again.
                        key={`${productId}:${cfg.pricing.mode}:${shownPacks(cfg.pricing)
                          .map((t) => `${t.id}${t.variant_id}${t.quantity}${t.is_default}`)
                          .join()}`}
                        variants={variants}
                        methods={{}}
                        slug={shown.slug || "preview"}
                        pricingMode={cfg.pricing.mode}
                        pricingTitle={cfg.pricing.section_title}
                        tiers={shownPacks(cfg.pricing)}
                        accentColor={cfg.theme.accent_color}
                        ctaBgColor={cfg.theme.cta_bg_color}
                        ctaTextColor={cfg.theme.cta_text_color}
                        priceNote={cfg.sections.price_note}
                        fees={landingFees(fees, cfg.delivery)}
                        delivery={cfg.delivery}
                        product={{ id: productId, name }}
                        picture={own?.images[0]?.storage_path ?? product?.image_path}
                        design={cfg.checkout}
                        texts={cfg.texts}
                        shownName={cfg.overrides.product_name}
                        preview
                      />
                    ) : (
                      <p className="p-6 text-center text-sm">Choose a product to see its price here.</p>
                    )
                  }
                />
              </div>
            </Frame>
          </div>
        </div>
      </div>
      <label className="flex items-center gap-2 border-t px-3 py-2 text-xs">
        <input type="checkbox" checked={everything} onChange={(e) => setEverything(e.target.checked)} />
        Also show scheduled and ended parts
      </label>
    </div>
  );
}
