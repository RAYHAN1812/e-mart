"use client";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  HelpCircle,
  ImagePlus,
  LayoutGrid,
  Megaphone,
  Palette,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { FEATURE_ICON_LABELS, TRUST_ICON_LABELS } from "@/components/landing/landing-icons";
import { RichTextEditor } from "@/components/landing/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_TRUST_ITEMS,
  LANDING_THEME_PRESETS,
  readableTextColor,
  type FeatureIcon,
  type LandingConfig,
  type LandingFeature,
  type PricingTier,
  type ShowcaseImage,
  type TrustIcon,
  type TrustItem,
} from "@/lib/landing/config";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";
import { importLandingImageUrl, saveLandingPageConfig, uploadLandingImage } from "../actions";
import { CreateLandingProduct } from "./create-product";
import { areaCls, ColorInput, fieldCls, makeId, SectionCard } from "./form-bits";
import { LandingBannersEditor } from "./landing-banners";
import { LandingLayoutEditor } from "./landing-layout";
import { LandingOffersEditor } from "./landing-offers";
import { LandingReviewsEditor } from "./landing-reviews";
import { LandingTypographyEditor } from "./landing-typography";
import { LandingLivePreview, type PreviewProduct } from "./live-preview";

export type LandingFormValue = {
  id?: string;
  product_id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string;
  hero_image_path: string;
  video_url: string;
  faqs: { q: string; a: string; enabled?: boolean }[];
  offer_text: string;
  offer_ends_at: string;
  cta_label: string;
  show_reviews: boolean;
  is_published: boolean;
  config: LandingConfig;
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export function LandingForm({
  initial,
  products: initialProducts,
  categories,
  canWrite,
  brandName,
  brandPhone,
  fontClassName = "",
}: {
  initial: LandingFormValue;
  products: PreviewProduct[];
  categories: { id: string; name: string; depth?: number }[];
  canWrite: boolean;
  brandName: string;
  brandPhone?: string | null;
  fontClassName?: string;
}) {
  const router = useRouter();
  const [pending, startSave] = useTransition();
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingShowcase, setUploadingShowcase] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState<string | null>(null);
  const [copiedUtm, setCopiedUtm] = useState(false);
  const [utmSource, setUtmSource] = useState("facebook");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [showcaseUrlDraft, setShowcaseUrlDraft] = useState("");

  const bannerInputRef = useRef<HTMLInputElement>(null);
  const showcaseInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<LandingFormValue>(() => ({
    ...initial,
    config: {
      ...initial.config,
      hero: {
        ...initial.config.hero,
        title_html: initial.config.hero.title_html || initial.headline,
        subtitle_html: initial.config.hero.subtitle_html || initial.subheadline,
      },
    },
  }));

  const [products, setProducts] = useState(initialProducts);
  const [source, setSource] = useState<"existing" | "new">("existing");
  const selectedProduct = products.find((p) => p.id === form.product_id) ?? null;

  const updateCfg = <K extends keyof LandingConfig>(section: K, patch: Partial<LandingConfig[K]>) => {
    setForm((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        [section]: {
          ...prev.config[section],
          ...patch,
        },
      },
    }));
  };

  const handleBannerUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadingBanner(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await uploadLandingImage(fd);
      if (res.error) setUploadError(res.error);
      else if (res.path) setForm((prev) => ({ ...prev, hero_image_path: res.path! }));
    } finally {
      setUploadingBanner(false);
      if (bannerInputRef.current) bannerInputRef.current.value = "";
    }
  };

  const handleShowcaseUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadError(null);
    setUploadingShowcase(true);
    try {
      const uploaded: ShowcaseImage[] = [];
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.set("file", file);
        const res = await uploadLandingImage(fd);
        if (res.error) {
          setUploadError(res.error);
        } else if (res.path) {
          uploaded.push({ path: res.path, alt: selectedProduct?.name ?? "" });
        }
      }
      if (uploaded.length) {
        setForm((prev) => ({
          ...prev,
          config: {
            ...prev.config,
            showcase: {
              ...prev.config.showcase,
              images: [...prev.config.showcase.images, ...uploaded].slice(0, 20),
            },
          },
        }));
      }
    } finally {
      setUploadingShowcase(false);
      if (showcaseInputRef.current) showcaseInputRef.current.value = "";
    }
  };

  const addShowcaseByUrl = async () => {
    const url = showcaseUrlDraft.trim();
    if (!url) return;
    setUploadError(null);
    setUploadingShowcase(true);
    try {
      // The server downloads the image and stores it with the shop's own images, so it can be shown on the page.
      const res = await importLandingImageUrl(url);
      if (res.error || !res.path) {
        setUploadError(res.error ?? "Couldn't add that image.");
        return;
      }
      const path = res.path;
      setForm((prev) => ({
        ...prev,
        config: {
          ...prev.config,
          showcase: {
            ...prev.config.showcase,
            images: [...prev.config.showcase.images, { path, alt: selectedProduct?.name ?? "" }].slice(0, 20),
          },
        },
      }));
      setShowcaseUrlDraft("");
    } finally {
      setUploadingShowcase(false);
    }
  };

  const addFeature = () => {
    const item: LandingFeature = {
      id: makeId("feat"),
      icon: "check",
      title: "",
      description: "",
    };
    updateCfg("features", { items: [...form.config.features.items, item].slice(0, 20) });
  };

  const updateFeature = (idx: number, patch: Partial<LandingFeature>) => {
    const next = form.config.features.items.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    updateCfg("features", { items: next });
  };

  const moveFeature = (idx: number, dir: -1 | 1) => {
    const next = [...form.config.features.items];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    updateCfg("features", { items: next });
  };

  const moveShowcase = (idx: number, dir: -1 | 1) => {
    const next = [...form.config.showcase.images];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    updateCfg("showcase", { images: next });
  };

  const addTier = () => {
    const firstVar = selectedProduct?.variants[0];
    const tierCount = form.config.pricing.tiers.length + 1;
    const tier: PricingTier = {
      id: makeId("tier"),
      label: tierCount === 1 ? "1 Pack" : `${tierCount} Pack Offer`,
      subtitle: tierCount === 1 ? "Single item" : `Bundle of ${tierCount}`,
      badge: tierCount === 2 ? "Most Popular" : "",
      variant_id: firstVar?.id ?? "",
      quantity: tierCount,
      free_delivery_badge: Boolean(firstVar?.free_delivery),
      is_default: tierCount === 1,
      enabled: true,
    };
    updateCfg("pricing", { tiers: [...form.config.pricing.tiers, tier].slice(0, 8) });
  };

  const moveTier = (idx: number, d: -1 | 1) => {
    const next = [...form.config.pricing.tiers];
    const j = idx + d;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j]!, next[idx]!];
    updateCfg("pricing", { tiers: next });
  };

  const updateTier = (idx: number, patch: Partial<PricingTier>) => {
    const next = form.config.pricing.tiers.map((t, i) => {
      if (patch.is_default === true)
        return i === idx ? { ...t, ...patch, is_default: true } : { ...t, is_default: false };
      return i === idx ? { ...t, ...patch } : t;
    });
    updateCfg("pricing", { tiers: next });
  };

  const addFaq = () => {
    setForm((prev) => ({ ...prev, faqs: [...prev.faqs, { q: "", a: "" }].slice(0, 20) }));
  };

  const copyUtmLink = async () => {
    const base = typeof window !== "undefined" ? window.location.origin : "";
    const params = new URLSearchParams();
    if (utmSource.trim()) params.set("utm_source", utmSource.trim());
    if (utmCampaign.trim()) params.set("utm_campaign", utmCampaign.trim());
    const qs = params.toString();
    const url = `${base}/lp/${form.slug || "your-slug"}${qs ? `?${qs}` : ""}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUtm(true);
      setTimeout(() => setCopiedUtm(false), 2000);
    } catch {}
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveOk(null);
    startSave(async () => {
      const cleanFaqs = form.faqs.filter((f) => f.q.trim() && f.a.trim());
      const cleanFeatures = form.config.features.items.filter((f) => f.title.trim());
      const cleanTrust = form.config.trust.items.filter((t) => t.title.trim());
      const res = await saveLandingPageConfig({
        id: form.id,
        product_id: form.product_id,
        slug: form.slug,
        title: form.title,
        headline: form.headline,
        subheadline: form.subheadline,
        hero_image_path: form.hero_image_path,
        video_url: form.video_url,
        offer_text: form.offer_text,
        offer_ends_at: form.offer_ends_at,
        cta_label: form.cta_label,
        show_reviews: form.show_reviews && form.config.sections.show_reviews,
        is_published: form.is_published,
        faqs: cleanFaqs,
        config: {
          ...form.config,
          features: { ...form.config.features, items: cleanFeatures },
          trust: { ...form.config.trust, items: cleanTrust },
        },
      });
      if (res.error) {
        setSaveError(res.error);
        return;
      }
      setSaveOk(res.ok ?? "Saved.");
      if (!form.id && res.id) {
        router.replace(`/admin/landing-pages/${res.id}?saved=1`);
      } else {
        router.refresh();
      }
    });
  };

  const bannerPreviewUrl = mediaUrl(form.hero_image_path, "site-media");

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Top Sticky Action Bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/95 px-4 py-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-bold">{form.id ? "Edit Landing Page" : "Create Landing Page"}</h1>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border bg-secondary/40 px-3 py-1 text-xs font-semibold">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm((p) => ({ ...p, is_published: e.target.checked }))}
              disabled={!canWrite}
              className="accent-primary"
            />
            <span className={form.is_published ? "text-emerald-700" : "text-muted-foreground"}>
              {form.is_published ? "Active (Live)" : "Draft"}
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {form.id && form.slug ? (
            <Button asChild type="button" variant="outline" size="sm">
              <a href={`/lp/${form.slug}?preview=1`} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-1.5 size-3.5" />
                Preview
              </a>
            </Button>
          ) : null}
          <Button asChild type="button" variant="ghost" size="sm">
            <Link href="/admin/landing-pages">Cancel</Link>
          </Button>
          <Button type="submit" size="sm" disabled={pending || !canWrite}>
            {pending ? "Saving…" : form.id ? "Save Changes" : "Publish / Save"}
          </Button>
        </div>
      </div>

      {saveError ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {saveError}
        </p>
      ) : null}
      {saveOk ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {saveOk}
        </p>
      ) : null}
      {uploadError ? (
        <p
          role="alert"
          className="rounded-lg border border-amber-500/30 bg-amber-50 px-4 py-2.5 text-sm text-amber-900"
        >
          {uploadError}
        </p>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        {/* Left: All Builder Sections */}
        <div className="space-y-5">
          {/* Product & URL Basics */}
          <SectionCard
            icon={LayoutGrid}
            title="Product & Page Settings"
            subtitle="Link this landing page to a product in your catalog"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex gap-2 sm:col-span-2" role="radiogroup" aria-label="Product source">
                {(
                  [
                    ["existing", "Select an existing product"],
                    ["new", "Create a new product for this page"],
                  ] as const
                ).map(([v, t]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={source === v}
                    onClick={() => setSource(v)}
                    className={cn(
                      "flex-1 rounded-lg border-2 px-3 py-2 text-left text-sm font-medium",
                      source === v ? "border-primary bg-primary/5" : "border-border hover:border-black/25",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {source === "new" ? (
                <div className="sm:col-span-2">
                  <CreateLandingProduct
                    categories={categories}
                    canWrite={canWrite}
                    onCreated={(p, defaultVariantId) => {
                      setProducts((cur) => [p, ...cur]);
                      setSource("existing");
                      setForm((prev) => ({
                        ...prev,
                        product_id: p.id,
                        slug: prev.slug || slugify(p.slug),
                        title: prev.title || p.name.slice(0, 120),
                        config: {
                          ...prev.config,
                          pricing:
                            p.variants.length > 1
                              ? {
                                  ...prev.config.pricing,
                                  mode: "pax",
                                  tiers: p.variants.slice(0, 8).map((v) => ({
                                    id: makeId("tier"),
                                    label: v.title,
                                    subtitle: "",
                                    badge: "",
                                    variant_id: v.id,
                                    quantity: 1,
                                    free_delivery_badge: false,
                                    enabled: true,
                                    is_default: defaultVariantId ? v.id === defaultVariantId : v === p.variants[0],
                                  })),
                                }
                              : { ...prev.config.pricing, mode: "regular", tiers: [] },
                        },
                      }));
                    }}
                  />
                </div>
              ) : null}
              <div className={cn("space-y-1 sm:col-span-2", source === "new" && "hidden")}>
                <Label htmlFor="lp-product">
                  Select Product <span className="text-destructive">*</span>
                </Label>
                <select
                  id="lp-product"
                  value={form.product_id}
                  required
                  disabled={!canWrite}
                  className={fieldCls}
                  onChange={(e) => {
                    const p = products.find((x) => x.id === e.target.value);
                    setForm((prev) => ({
                      ...prev,
                      product_id: e.target.value,
                      slug: prev.slug || (p ? slugify(p.slug) : ""),
                      title: prev.title || (p ? p.name.slice(0, 120) : ""),
                    }));
                  }}
                >
                  <option value="">Select a product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.variants[0] ? ` — ${formatBDT(p.variants[0].price)}` : ""}
                    </option>
                  ))}
                </select>
                {selectedProduct ? (
                  <div className="mt-2 flex items-center gap-3 rounded-lg border bg-secondary/30 p-2 text-xs">
                    {mediaUrl(selectedProduct.image_path) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mediaUrl(selectedProduct.image_path)!}
                        alt={selectedProduct.name}
                        className="size-10 rounded border bg-white object-contain"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{selectedProduct.name}</p>
                      <p className="text-muted-foreground">
                        {selectedProduct.variants.length} variant(s) • Starting at{" "}
                        {selectedProduct.variants[0] ? formatBDT(selectedProduct.variants[0].price) : "–"}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="lp-slug">
                  Page URL Slug <span className="text-destructive">*</span>
                </Label>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-muted-foreground">/lp/</span>
                  <Input
                    id="lp-slug"
                    value={form.slug}
                    onChange={(e) => setForm((p) => ({ ...p, slug: slugify(e.target.value) }))}
                    required
                    disabled={!canWrite}
                    placeholder="hand-gloves-offer"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="lp-title">
                  SEO / Browser Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="lp-title"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  required
                  disabled={!canWrite}
                  maxLength={120}
                  placeholder="Special Offer - Hand Gloves"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="lp-seo-desc">Meta Description (Optional)</Label>
                <Input
                  id="lp-seo-desc"
                  value={form.config.seo.meta_description ?? ""}
                  onChange={(e) => updateCfg("seo", { meta_description: e.target.value })}
                  disabled={!canWrite}
                  maxLength={300}
                  placeholder="Short description shown when sharing this link on Facebook or WhatsApp"
                />
              </div>
            </div>

            {/* Ad Link + UTM Generator */}
            {form.slug ? (
              <div className="rounded-lg border bg-secondary/25 p-3">
                <p className="mb-2 text-xs font-semibold">Ad Campaign Link Generator (UTM)</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={utmSource}
                    onChange={(e) => setUtmSource(e.target.value)}
                    placeholder="utm_source (e.g. facebook)"
                    className="h-8 w-36 text-xs"
                  />
                  <Input
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    placeholder="utm_campaign (optional)"
                    className="h-8 flex-1 text-xs"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={copyUtmLink} className="h-8 text-xs">
                    {copiedUtm ? (
                      <Check className="mr-1 size-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="mr-1 size-3.5" />
                    )}
                    {copiedUtm ? "Copied" : "Copy Ad Link"}
                  </Button>
                </div>
              </div>
            ) : null}
          </SectionCard>

          {/* 📢 Top Header Section */}
          <SectionCard
            icon={Megaphone}
            title="Top Header Section"
            subtitle="Announcement bar, logo, and direct call button"
          >
            <div className="space-y-1">
              <Label htmlFor="lp-topper">Topper Message (Optional)</Label>
              <Input
                id="lp-topper"
                value={form.config.header.topper_message ?? ""}
                onChange={(e) => updateCfg("header", { topper_message: e.target.value })}
                disabled={!canWrite}
                maxLength={220}
                placeholder="🔥 আজকের মধ্যে অর্ডার করলেই সারা দেশে ফ্রি ডেলিভারি!"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <ColorInput
                id="lp-topper-bg"
                label="Topper Background"
                value={form.config.header.topper_bg}
                onChange={(v) => updateCfg("header", { topper_bg: v })}
                disabled={!canWrite}
              />
              <ColorInput
                id="lp-topper-text"
                label="Topper Text Color"
                value={form.config.header.topper_text}
                onChange={(v) => updateCfg("header", { topper_text: v })}
                disabled={!canWrite}
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.config.header.show_logo}
                  onChange={(e) => updateCfg("header", { show_logo: e.target.checked })}
                  disabled={!canWrite}
                />
                Show Site Logo
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.config.header.show_call_button}
                  onChange={(e) => updateCfg("header", { show_call_button: e.target.checked })}
                  disabled={!canWrite}
                />
                Show Call Hotline Button
              </label>
            </div>

            {form.config.header.show_call_button ? (
              <div className="space-y-1">
                <Label htmlFor="lp-call-phone">Custom Hotline Number (blank uses store phone)</Label>
                <Input
                  id="lp-call-phone"
                  value={form.config.header.call_phone ?? ""}
                  onChange={(e) => updateCfg("header", { call_phone: e.target.value })}
                  disabled={!canWrite}
                  maxLength={30}
                  placeholder={brandPhone || "01XXXXXXXXX"}
                />
              </div>
            ) : null}
          </SectionCard>

          {/* 🎯 Hero Section */}
          <SectionCard
            icon={Sparkles}
            title="Hero Section"
            subtitle="Main headline, subtitle, CTA button, and WhatsApp order link"
          >
            <div className="space-y-1">
              <Label htmlFor="lp-badge">Offer / Urgency Badge (Optional)</Label>
              <Input
                id="lp-badge"
                value={form.config.hero.badge_text ?? ""}
                onChange={(e) => updateCfg("hero", { badge_text: e.target.value })}
                disabled={!canWrite}
                maxLength={80}
                placeholder="🔥 সীমিত সময়ের স্পেশাল অফার"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lp-hero-title">
                Hero Title <span className="text-destructive">*</span> (Rich Text)
              </Label>
              <RichTextEditor
                id="lp-hero-title"
                value={form.config.hero.title_html ?? ""}
                onChange={(html) => updateCfg("hero", { title_html: html })}
                placeholder="আপনার প্রোডাক্টের আকর্ষণীয় শিরোনাম লিখুন..."
                minHeight="min-h-20"
                compact
                disabled={!canWrite}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lp-hero-sub">Hero Subtitle (Rich Text)</Label>
              <RichTextEditor
                id="lp-hero-sub"
                value={form.config.hero.subtitle_html ?? ""}
                onChange={(html) => updateCfg("hero", { subtitle_html: html })}
                placeholder="কাস্টমার কেন এই পণ্যটি এখনই কিনবেন সংক্ষেপে লিখুন..."
                minHeight="min-h-24"
                disabled={!canWrite}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="lp-cta">CTA Button Text</Label>
                <Input
                  id="lp-cta"
                  value={form.cta_label}
                  onChange={(e) => setForm((p) => ({ ...p, cta_label: e.target.value }))}
                  required
                  disabled={!canWrite}
                  maxLength={40}
                  placeholder="এখনই অর্ডার করুন"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lp-offer-text">Offer Highlight Text (Optional)</Label>
                <Input
                  id="lp-offer-text"
                  value={form.offer_text}
                  onChange={(e) => setForm((p) => ({ ...p, offer_text: e.target.value }))}
                  disabled={!canWrite}
                  maxLength={200}
                  placeholder="আজকের অর্ডারে ফ্রি ডেলিভারি!"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lp-wa-phone">WhatsApp Phone Number</Label>
                <Input
                  id="lp-wa-phone"
                  value={form.config.hero.whatsapp_phone ?? ""}
                  onChange={(e) => updateCfg("hero", { whatsapp_phone: e.target.value })}
                  disabled={!canWrite}
                  maxLength={30}
                  placeholder="017XXXXXXXX or 88017XXXXXXXX"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lp-wa-label">WhatsApp Button Label</Label>
                <Input
                  id="lp-wa-label"
                  value={form.config.hero.whatsapp_label ?? "WhatsApp Order"}
                  onChange={(e) => updateCfg("hero", { whatsapp_label: e.target.value })}
                  disabled={!canWrite}
                  maxLength={50}
                  placeholder="WhatsApp-এ অর্ডার করুন"
                />
              </div>
            </div>
          </SectionCard>

          {/* 🎬 Media Section */}
          <SectionCard
            icon={Video}
            title="Media Section (Banner Image OR YouTube Video)"
            subtitle="Add a banner image, a YouTube/Facebook video, or both"
          >
            <div className="space-y-2">
              <Label>Banner Image (Max 5MB • JPG, PNG, WebP, AVIF • Recommended: 1920×1080px)</Label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => handleBannerUpload(e.target.files)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingBanner || !canWrite}
                  onClick={() => bannerInputRef.current?.click()}
                >
                  <Upload className="mr-1.5 size-3.5" />
                  {uploadingBanner ? "Uploading…" : "Upload Banner"}
                </Button>
                <Input
                  value={form.hero_image_path}
                  onChange={(e) => setForm((p) => ({ ...p, hero_image_path: e.target.value }))}
                  disabled={!canWrite}
                  placeholder="Or paste image URL / storage path (blank uses product image)"
                  className="min-w-52 flex-1"
                />
                {form.hero_image_path ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setForm((p) => ({ ...p, hero_image_path: "" }))}
                    className="text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </div>
              {bannerPreviewUrl ? (
                <div className="overflow-hidden rounded-lg border bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerPreviewUrl} alt="Banner preview" className="max-h-48 w-full object-contain" />
                </div>
              ) : null}
            </div>

            <div className="space-y-2 border-t pt-4">
              <Label htmlFor="lp-video">YouTube or Facebook Video URL</Label>
              <Input
                id="lp-video"
                value={form.video_url}
                onChange={(e) => setForm((p) => ({ ...p, video_url: e.target.value }))}
                disabled={!canWrite}
                placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              />
              <div className="flex flex-wrap gap-6 pt-1">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.config.hero.video_autoplay_muted}
                    onChange={(e) => updateCfg("hero", { video_autoplay_muted: e.target.checked })}
                    disabled={!canWrite}
                  />
                  Autoplay with muted sound
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.config.hero.video_loop}
                    onChange={(e) => updateCfg("hero", { video_loop: e.target.checked })}
                    disabled={!canWrite}
                  />
                  Loop video continuously
                </label>
              </div>
            </div>
          </SectionCard>

          {/* ⏰ Countdown Timer */}
          <SectionCard
            icon={Clock}
            title="Countdown Timer"
            subtitle="Drive urgency with a fixed deadline or resetting evergreen timer"
          >
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.config.countdown.enabled}
                onChange={(e) => updateCfg("countdown", { enabled: e.target.checked })}
                disabled={!canWrite}
              />
              Enable Countdown Timer
            </label>

            {form.config.countdown.enabled ? (
              <div className="grid gap-4 rounded-lg border bg-secondary/20 p-3.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="lp-cd-mode">Timer Mode</Label>
                  <select
                    id="lp-cd-mode"
                    className={fieldCls}
                    value={form.config.countdown.mode}
                    onChange={(e) => updateCfg("countdown", { mode: e.target.value as "fixed" | "evergreen" })}
                    disabled={!canWrite}
                  >
                    <option value="fixed">Fixed Date & Time (Bangladesh UTC+6)</option>
                    <option value="evergreen">Evergreen (Resets per visitor)</option>
                  </select>
                </div>

                {form.config.countdown.mode === "fixed" ? (
                  <div className="space-y-1">
                    <Label htmlFor="lp-offer-end">End Date & Time</Label>
                    <Input
                      id="lp-offer-end"
                      type="datetime-local"
                      value={form.offer_ends_at}
                      onChange={(e) => setForm((p) => ({ ...p, offer_ends_at: e.target.value }))}
                      disabled={!canWrite}
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label htmlFor="lp-cd-hours">Evergreen Duration (Hours)</Label>
                    <Input
                      id="lp-cd-hours"
                      type="number"
                      min={1}
                      max={72}
                      value={form.config.countdown.evergreen_hours}
                      onChange={(e) =>
                        updateCfg("countdown", {
                          evergreen_hours: Math.max(1, Math.min(72, Number(e.target.value) || 12)),
                        })
                      }
                      disabled={!canWrite}
                    />
                  </div>
                )}

                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="lp-cd-label">Timer Label</Label>
                  <Input
                    id="lp-cd-label"
                    value={form.config.countdown.label ?? ""}
                    onChange={(e) => updateCfg("countdown", { label: e.target.value })}
                    disabled={!canWrite}
                    maxLength={80}
                    placeholder="অফার শেষ হতে বাকি"
                  />
                </div>
              </div>
            ) : null}
          </SectionCard>

          {/* ✨ Features */}
          <SectionCard
            icon={Sparkles}
            title="Features"
            subtitle="Highlight key product benefits with icons and descriptions"
            action={
              <Button type="button" variant="outline" size="sm" onClick={addFeature} disabled={!canWrite}>
                <Plus className="mr-1 size-3.5" />
                Add Feature
              </Button>
            }
          >
            <div className="space-y-1.5">
              <Label htmlFor="lp-feat-title">Features Section Title (Rich Text)</Label>
              <RichTextEditor
                id="lp-feat-title"
                value={form.config.features.title_html ?? ""}
                onChange={(html) => updateCfg("features", { title_html: html })}
                placeholder="কেন এই পণ্যটি নিবেন?"
                minHeight="min-h-14"
                compact
                disabled={!canWrite}
              />
            </div>

            {form.config.features.items.length === 0 ? (
              <p className="rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">
                No features added yet. Click “Add Feature” to create icon cards.
              </p>
            ) : (
              <div className="space-y-3">
                {form.config.features.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid gap-2.5 rounded-lg border bg-secondary/20 p-3 sm:grid-cols-[120px_1fr_auto]"
                  >
                    <select
                      className={fieldCls}
                      value={item.icon}
                      aria-label="Feature icon"
                      onChange={(e) => updateFeature(idx, { icon: e.target.value as FeatureIcon })}
                      disabled={!canWrite}
                    >
                      {FEATURE_ICON_LABELS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <div className="space-y-2">
                      <Input
                        value={item.title}
                        onChange={(e) => updateFeature(idx, { title: e.target.value })}
                        placeholder="Feature title (e.g. 100% Waterproof & Durable)"
                        maxLength={160}
                        disabled={!canWrite}
                      />
                      <Input
                        value={item.description ?? ""}
                        onChange={(e) => updateFeature(idx, { description: e.target.value })}
                        placeholder="Optional short description"
                        maxLength={400}
                        disabled={!canWrite}
                        className="text-xs"
                      />
                    </div>
                    <div className="flex items-start gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="size-8 p-0"
                        disabled={idx === 0 || !canWrite}
                        onClick={() => moveFeature(idx, -1)}
                        aria-label="Move feature up"
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="size-8 p-0"
                        disabled={idx === form.config.features.items.length - 1 || !canWrite}
                        onClick={() => moveFeature(idx, 1)}
                        aria-label="Move feature down"
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="size-8 p-0 text-destructive"
                        disabled={!canWrite}
                        onClick={() =>
                          updateCfg("features", {
                            items: form.config.features.items.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Remove feature"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* 🖼️ Product Showcase */}
          <SectionCard
            icon={ImagePlus}
            title="Product Showcase"
            subtitle="Multiple product images shown in an interactive lightbox gallery"
          >
            <div className="space-y-1.5">
              <Label htmlFor="lp-showcase-title">Showcase Section Title (Rich Text)</Label>
              <RichTextEditor
                id="lp-showcase-title"
                value={form.config.showcase.title_html ?? ""}
                onChange={(html) => updateCfg("showcase", { title_html: html })}
                placeholder="পণ্যের ছবি ও বিস্তারিত দেখুন"
                minHeight="min-h-14"
                compact
                disabled={!canWrite}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={showcaseInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                className="hidden"
                onChange={(e) => handleShowcaseUpload(e.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingShowcase || !canWrite}
                onClick={() => showcaseInputRef.current?.click()}
              >
                <Upload className="mr-1.5 size-3.5" />
                {uploadingShowcase ? "Uploading…" : "Upload Showcase Images"}
              </Button>
              <Input
                value={showcaseUrlDraft}
                onChange={(e) => setShowcaseUrlDraft(e.target.value)}
                placeholder="Or paste image URL..."
                className="min-w-48 flex-1"
                disabled={!canWrite}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addShowcaseByUrl}
                disabled={!canWrite || uploadingShowcase}
              >
                Add URL
              </Button>
            </div>

            {form.config.showcase.images.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                Leave empty to automatically showcase the selected product’s own gallery images.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {form.config.showcase.images.map((img, i) => {
                  const preview = mediaUrl(img.path, "site-media");
                  return (
                    <div key={`${img.path}-${i}`} className="space-y-1.5 rounded-lg border bg-secondary/20 p-2">
                      <div className="relative aspect-square overflow-hidden rounded border bg-white">
                        {preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={preview} alt={img.alt || ""} className="size-full object-contain p-1" />
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            updateCfg("showcase", {
                              images: form.config.showcase.images.filter((_, idx) => idx !== i),
                            })
                          }
                          aria-label="Remove image"
                          className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/65 text-white hover:bg-destructive"
                        >
                          <Trash2 className="size-3" />
                        </button>
                        <div className="absolute bottom-1 left-1 flex gap-1">
                          <button
                            type="button"
                            disabled={!canWrite || i === 0}
                            onClick={() => moveShowcase(i, -1)}
                            aria-label="Move image earlier"
                            className="grid size-6 place-items-center rounded-full bg-black/65 text-white disabled:opacity-30"
                          >
                            <ArrowUp className="size-3" />
                          </button>
                          <button
                            type="button"
                            disabled={!canWrite || i === form.config.showcase.images.length - 1}
                            onClick={() => moveShowcase(i, 1)}
                            aria-label="Move image later"
                            className="grid size-6 place-items-center rounded-full bg-black/65 text-white disabled:opacity-30"
                          >
                            <ArrowDown className="size-3" />
                          </button>
                        </div>
                      </div>
                      <Input
                        value={img.alt ?? ""}
                        onChange={(e) => {
                          const next = form.config.showcase.images.map((x, idx) =>
                            idx === i ? { ...x, alt: e.target.value } : x,
                          );
                          updateCfg("showcase", { images: next });
                        }}
                        placeholder="Image caption / alt text"
                        className="h-7 text-xs"
                        disabled={!canWrite}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          {/* Banners */}
          <SectionCard
            icon={Megaphone}
            title="Banners"
            subtitle="Several banners with their own position, screens and schedule (Dhaka time)"
          >
            <LandingBannersEditor
              items={form.config.banners.items}
              onChange={(items) => updateCfg("banners", { items })}
              canWrite={canWrite}
              onError={setUploadError}
            />
          </SectionCard>

          {/* Landing-only product text */}
          <SectionCard
            icon={Tag}
            title="Product text for this page only"
            subtitle="Replaces the product name and description on this landing page. The store product is not changed"
          >
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="ov-name" className="text-xs font-medium">
                  Display name
                </Label>
                <Input
                  id="ov-name"
                  value={form.config.overrides.product_name}
                  maxLength={160}
                  disabled={!canWrite}
                  placeholder={selectedProduct?.name ?? "Product name"}
                  onChange={(e) => updateCfg("overrides", { product_name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ov-desc" className="text-xs font-medium">
                  Description
                </Label>
                <textarea
                  id="ov-desc"
                  rows={4}
                  maxLength={4000}
                  className={areaCls}
                  disabled={!canWrite}
                  value={form.config.overrides.short_description}
                  placeholder="Empty uses the product's own description"
                  onChange={(e) => updateCfg("overrides", { short_description: e.target.value })}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Orders still record the real product name, price and variant.
              </p>
            </div>
          </SectionCard>

          {/* Landing-only prices */}
          <SectionCard
            icon={Tag}
            title="Landing-page prices"
            subtitle="A price for this page only. The store product price is not changed"
          >
            <LandingOffersEditor
              variants={selectedProduct?.variants ?? []}
              items={form.config.offers.items}
              canWrite={canWrite}
              onChange={(items) => updateCfg("offers", { items })}
            />
          </SectionCard>

          {/* 💰 Pricing Configuration */}
          <SectionCard
            icon={Tag}
            title="Pricing Configuration"
            subtitle="Choose Regular single-price checkout or Pax (quantity-based tier/bundle) cards backed by real database variants"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => updateCfg("pricing", { mode: "regular" })}
                className={cn(
                  "rounded-xl border-2 p-3.5 text-left transition-colors",
                  form.config.pricing.mode === "regular"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-black/25",
                )}
              >
                <p className="text-sm font-bold">Regular Pricing (Single Price)</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Shows the product’s normal price & optional variant buttons
                </p>
              </button>
              <button
                type="button"
                onClick={() => updateCfg("pricing", { mode: "pax" })}
                className={cn(
                  "rounded-xl border-2 p-3.5 text-left transition-colors",
                  form.config.pricing.mode === "pax"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-black/25",
                )}
              >
                <p className="text-sm font-bold">Pax Pricing (Quantity-based Tiers)</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Bundle cards like “1 Pack”, “2 Pack (Best Value)”, linked to real variants
                </p>
              </button>
            </div>

            {form.config.pricing.mode === "pax" ? (
              <div className="space-y-3 rounded-lg border bg-secondary/20 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Input
                    value={form.config.pricing.section_title ?? ""}
                    onChange={(e) => updateCfg("pricing", { section_title: e.target.value })}
                    placeholder="Section title (e.g. প্যাকেজ নির্বাচন করুন)"
                    className="h-9 max-w-xs"
                    disabled={!canWrite}
                  />
                  <Button type="button" variant="outline" size="sm" onClick={addTier} disabled={!canWrite}>
                    <Plus className="mr-1 size-3.5" />
                    Add Pricing Tier
                  </Button>
                </div>

                {form.config.pricing.tiers.length === 0 ? (
                  <p className="rounded border border-dashed p-4 text-center text-xs text-muted-foreground">
                    Add tiers to let buyers pick bundles. Each package takes its price from the product variant it is
                    linked to (shown in brackets); names, notes and badges here only change this landing page, never the
                    main product.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {form.config.pricing.tiers.map((tier, idx) => (
                      <div key={tier.id} className="space-y-2.5 rounded-lg border bg-background p-3">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <Input
                            value={tier.label}
                            onChange={(e) => updateTier(idx, { label: e.target.value })}
                            placeholder="Label (e.g. 2 Pack)"
                            disabled={!canWrite}
                          />
                          <Input
                            value={tier.subtitle ?? ""}
                            onChange={(e) => updateTier(idx, { subtitle: e.target.value })}
                            placeholder="Subtitle (e.g. Family Pack)"
                            disabled={!canWrite}
                          />
                          <Input
                            value={tier.badge ?? ""}
                            onChange={(e) => updateTier(idx, { badge: e.target.value })}
                            placeholder="Badge (e.g. Most Popular)"
                            disabled={!canWrite}
                          />
                        </div>
                        <div className="grid items-center gap-2 sm:grid-cols-[1fr_90px_auto]">
                          <select
                            className={fieldCls}
                            value={tier.variant_id ?? ""}
                            onChange={(e) => updateTier(idx, { variant_id: e.target.value })}
                            disabled={!canWrite}
                            aria-label="Linked product variant"
                          >
                            <option value="">Default variant</option>
                            {(selectedProduct?.variants ?? []).map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.title} ({formatBDT(v.price)})
                              </option>
                            ))}
                          </select>
                          <Input
                            type="number"
                            min={1}
                            max={10}
                            value={tier.quantity}
                            onChange={(e) =>
                              updateTier(idx, { quantity: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })
                            }
                            aria-label="Quantity"
                            disabled={!canWrite}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() =>
                              updateCfg("pricing", {
                                tiers: form.config.pricing.tiers.filter((_, i) => i !== idx),
                              })
                            }
                            disabled={!canWrite}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                        <div className="flex flex-wrap gap-5 text-xs">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={tier.enabled !== false}
                              onChange={(e) => updateTier(idx, { enabled: e.target.checked })}
                              disabled={!canWrite}
                            />
                            Show to shoppers
                          </label>
                          <span className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label="Move package up"
                              disabled={!canWrite || idx === 0}
                              onClick={() => moveTier(idx, -1)}
                            >
                              <ChevronUp className="size-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move package down"
                              disabled={!canWrite || idx === form.config.pricing.tiers.length - 1}
                              onClick={() => moveTier(idx, 1)}
                            >
                              <ChevronDown className="size-4" />
                            </button>
                          </span>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={Boolean(tier.free_delivery_badge)}
                              onChange={(e) => updateTier(idx, { free_delivery_badge: e.target.checked })}
                              disabled={!canWrite}
                            />
                            Show Free Delivery badge
                          </label>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              name="lp-default-tier"
                              checked={Boolean(tier.is_default)}
                              onChange={() => updateTier(idx, { is_default: true })}
                              disabled={!canWrite}
                            />
                            Pre-selected default
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </SectionCard>

          {/* 🎨 Styling & Colors */}
          <SectionCard
            icon={Palette}
            title="Styling & Colors"
            subtitle="Pick a preset or customize every landing page color"
            action={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const brandPreset = LANDING_THEME_PRESETS[0]!;
                  updateCfg("theme", {
                    preset: brandPreset.id,
                    bg_color: brandPreset.bg_color,
                    card_bg_color: brandPreset.card_bg_color,
                    text_color: brandPreset.text_color,
                    muted_color: brandPreset.muted_color,
                    cta_bg_color: brandPreset.cta_bg_color,
                    cta_text_color: brandPreset.cta_text_color,
                    accent_color: brandPreset.accent_color,
                  });
                }}
              >
                <RotateCcw className="mr-1 size-3.5" />
                Reset
              </Button>
            }
          >
            <div className="flex flex-wrap gap-2">
              {LANDING_THEME_PRESETS.map((preset) => {
                const active = form.config.theme.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      updateCfg("theme", {
                        preset: preset.id,
                        bg_color: preset.bg_color,
                        card_bg_color: preset.card_bg_color,
                        text_color: preset.text_color,
                        muted_color: preset.muted_color,
                        cta_bg_color: preset.cta_bg_color,
                        cta_text_color: preset.cta_text_color,
                        accent_color: preset.accent_color,
                      })
                    }
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                      active ? "border-primary bg-primary/10 font-semibold" : "border-border hover:bg-secondary/60",
                    )}
                  >
                    <span className="flex -space-x-1">
                      <span
                        className="size-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.bg_color }}
                      />
                      <span
                        className="size-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.accent_color }}
                      />
                      <span
                        className="size-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.cta_bg_color }}
                      />
                    </span>
                    {preset.name}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 pt-2 sm:grid-cols-2 md:grid-cols-3">
              <ColorInput
                id="lp-bg-color"
                label="Background Color"
                hint="Page background color"
                value={form.config.theme.bg_color}
                onChange={(v) => updateCfg("theme", { preset: "custom", bg_color: v })}
                disabled={!canWrite}
              />
              <ColorInput
                id="lp-card-color"
                label="Card Background"
                hint="Sections & order box"
                value={form.config.theme.card_bg_color}
                onChange={(v) => updateCfg("theme", { preset: "custom", card_bg_color: v })}
                disabled={!canWrite}
              />
              <ColorInput
                id="lp-text-color"
                label="Text Color"
                hint="Headings and body text"
                value={form.config.theme.text_color}
                onChange={(v) => updateCfg("theme", { preset: "custom", text_color: v })}
                disabled={!canWrite}
              />
              <ColorInput
                id="lp-accent-color"
                label="Accent Color"
                hint="Icons, badges & borders"
                value={form.config.theme.accent_color}
                onChange={(v) => updateCfg("theme", { preset: "custom", accent_color: v })}
                disabled={!canWrite}
              />
              <ColorInput
                id="lp-cta-color"
                label="CTA Button Color"
                hint="Order & action button"
                value={form.config.theme.cta_bg_color}
                onChange={(v) =>
                  updateCfg("theme", {
                    preset: "custom",
                    cta_bg_color: v,
                    cta_text_color: readableTextColor(v),
                  })
                }
                disabled={!canWrite}
              />
              <ColorInput
                id="lp-cta-text-color"
                label="CTA Text Color"
                hint="Auto-adjusted for contrast"
                value={form.config.theme.cta_text_color}
                onChange={(v) => updateCfg("theme", { preset: "custom", cta_text_color: v })}
                disabled={!canWrite}
              />
            </div>
          </SectionCard>

          {/* Typography */}
          <SectionCard
            icon={Palette}
            title="Typography"
            subtitle="Font, size, weight, colour and alignment for each part, separately for phones and larger screens"
          >
            <LandingTypographyEditor
              value={form.config.typography}
              onChange={(typography) => setForm((p) => ({ ...p, config: { ...p.config, typography } }))}
              canWrite={canWrite}
            />
          </SectionCard>

          {/* Page sections */}
          <SectionCard
            icon={LayoutGrid}
            title="Page sections"
            subtitle="Add, edit, delete, turn on or off and reorder the sections under the hero"
          >
            <LandingLayoutEditor
              config={form.config}
              canWrite={canWrite}
              onError={setUploadError}
              onChange={({ sections, show }) =>
                setForm((p) => ({
                  ...p,
                  config: {
                    ...p.config,
                    layout: { sections },
                    sections: { ...p.config.sections, ...show },
                  },
                }))
              }
            />
          </SectionCard>

          {/* 🛡️ Trust Strip & Urgency */}
          <SectionCard
            icon={ShieldCheck}
            title="Trust Badges & Section Visibility"
            subtitle="Toggle sections and edit guarantee badges"
          >
            <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
              {[
                ["show_media", "Media (Banner / Video)"],
                ["show_trust", "Trust Badges"],
                ["show_features", "Features Section"],
                ["show_showcase", "Product Showcase"],
                ["show_description", "Product Description"],
                ["show_reviews", "Verified Reviews"],
                ["show_faq", "FAQ Section"],
                ["show_sticky_bar", "Sticky Mobile Bar"],
                ["show_stock_urgency", "Urgency Line"],
                ["show_delivery_time", "Delivery time line"],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-md border bg-secondary/20 px-3 py-2 text-xs font-medium"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(form.config.sections[key as keyof LandingConfig["sections"]])}
                    onChange={(e) => {
                      const val = e.target.checked;
                      updateCfg("sections", { [key]: val } as Partial<LandingConfig["sections"]>);
                      if (key === "show_reviews") setForm((p) => ({ ...p, show_reviews: val }));
                    }}
                    disabled={!canWrite}
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="space-y-1">
              <Label htmlFor="lp-price-note">Comment under the price (optional)</Label>
              <Input
                id="lp-price-note"
                value={form.config.sections.price_note ?? ""}
                onChange={(e) => updateCfg("sections", { price_note: e.target.value })}
                placeholder="For example: free delivery on 2 packs"
                maxLength={200}
                disabled={!canWrite}
              />
            </div>

            {form.config.sections.show_stock_urgency ? (
              <div className="space-y-1">
                <Label htmlFor="lp-urgency-text">Urgency Message</Label>
                <Input
                  id="lp-urgency-text"
                  value={form.config.sections.urgency_text ?? ""}
                  onChange={(e) => updateCfg("sections", { urgency_text: e.target.value })}
                  placeholder="⚡ স্টকে মাত্র সীমিত পরিমাণ পণ্য বাকি আছে!"
                  maxLength={160}
                  disabled={!canWrite}
                />
              </div>
            ) : null}

            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Trust Strip Items</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => updateCfg("trust", { items: DEFAULT_TRUST_ITEMS })}
                >
                  Restore defaults
                </Button>
              </div>
              {form.config.trust.items.map((t, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[110px_1fr_1fr_auto]">
                  <select
                    className={fieldCls}
                    value={t.icon}
                    aria-label="Trust icon"
                    onChange={(e) => {
                      const next = form.config.trust.items.map((x, idx) =>
                        idx === i ? { ...x, icon: e.target.value as TrustIcon } : x,
                      );
                      updateCfg("trust", { items: next });
                    }}
                    disabled={!canWrite}
                  >
                    {TRUST_ICON_LABELS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <Input
                    value={t.title}
                    onChange={(e) => {
                      const next: TrustItem[] = form.config.trust.items.map((x, idx) =>
                        idx === i ? { ...x, title: e.target.value } : x,
                      );
                      updateCfg("trust", { items: next });
                    }}
                    placeholder="Title"
                    disabled={!canWrite}
                  />
                  <Input
                    value={t.subtitle ?? ""}
                    onChange={(e) => {
                      const next: TrustItem[] = form.config.trust.items.map((x, idx) =>
                        idx === i ? { ...x, subtitle: e.target.value } : x,
                      );
                      updateCfg("trust", { items: next });
                    }}
                    placeholder="Subtitle"
                    disabled={!canWrite}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => updateCfg("trust", { items: form.config.trust.items.filter((_, idx) => idx !== i) })}
                    disabled={!canWrite}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* ❓ FAQ */}
          <SectionCard
            icon={HelpCircle}
            title="Frequently Asked Questions"
            subtitle="Answer common buyer objections right below the order form"
            action={
              <Button type="button" variant="outline" size="sm" onClick={addFaq} disabled={!canWrite}>
                <Plus className="mr-1 size-3.5" />
                Add FAQ
              </Button>
            }
          >
            {form.faqs.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                No FAQs yet. Click “Add FAQ” to add questions and answers.
              </p>
            ) : (
              <div className="space-y-3">
                {form.faqs.map((faq, i) => (
                  <div key={i} className="space-y-2 rounded-lg border bg-secondary/20 p-3">
                    <div className="flex items-center gap-2">
                      <Input
                        value={faq.q}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            faqs: p.faqs.map((x, idx) => (idx === i ? { ...x, q: e.target.value } : x)),
                          }))
                        }
                        placeholder="Question (e.g. ডেলিভারি চার্জ কত?)"
                        disabled={!canWrite}
                      />
                      <label className="flex items-center gap-1 text-xs whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={faq.enabled !== false}
                          disabled={!canWrite}
                          aria-label={`Show question ${i + 1}`}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              faqs: p.faqs.map((x, idx) => (idx === i ? { ...x, enabled: e.target.checked } : x)),
                            }))
                          }
                        />
                        Show
                      </label>
                      {(
                        [
                          [-1, ChevronUp, "Move question up"],
                          [1, ChevronDown, "Move question down"],
                        ] as const
                      ).map(([d, Icon, label]) => (
                        <Button
                          key={label}
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={label}
                          disabled={!canWrite || i + d < 0 || i + d >= form.faqs.length}
                          onClick={() =>
                            setForm((p) => {
                              const next = [...p.faqs];
                              [next[i], next[i + d]] = [next[i + d]!, next[i]!];
                              return { ...p, faqs: next };
                            })
                          }
                        >
                          <Icon className="size-4" />
                        </Button>
                      ))}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() => setForm((p) => ({ ...p, faqs: p.faqs.filter((_, idx) => idx !== i) }))}
                        disabled={!canWrite}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    <textarea
                      value={faq.a}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          faqs: p.faqs.map((x, idx) => (idx === i ? { ...x, a: e.target.value } : x)),
                        }))
                      }
                      placeholder="Answer..."
                      className={`${areaCls} min-h-16`}
                      disabled={!canWrite}
                    />
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* ⭐ Customer reviews */}
          <SectionCard
            icon={Sparkles}
            title="Customer Reviews"
            subtitle="Add, edit, publish and reorder the reviews shown on this page"
          >
            <LandingReviewsEditor
              items={form.config.reviews.items}
              canWrite={canWrite}
              onChange={(items) => updateCfg("reviews", { items })}
            />
          </SectionCard>

          {/* 🦶 Footer Section */}
          <SectionCard icon={Eye} title="Footer Section" subtitle="Show or hide footer and add custom text">
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.config.footer.show}
                  onChange={(e) => updateCfg("footer", { show: e.target.checked })}
                  disabled={!canWrite}
                />
                Show Footer Section
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.config.footer.show_policy_links}
                  onChange={(e) => updateCfg("footer", { show_policy_links: e.target.checked })}
                  disabled={!canWrite || !form.config.footer.show}
                />
                Show Return & Privacy Policy links
              </label>
            </div>
            {form.config.footer.show ? (
              <div className="space-y-1">
                <Label htmlFor="lp-footer-text">Custom Footer Text (Optional)</Label>
                <textarea
                  id="lp-footer-text"
                  value={form.config.footer.custom_text ?? ""}
                  onChange={(e) => updateCfg("footer", { custom_text: e.target.value })}
                  maxLength={400}
                  disabled={!canWrite}
                  className={`${areaCls} min-h-16`}
                  placeholder="হটলাইন: ০১৭XXXXXXXX • ২৪/৭ সাপোর্ট"
                />
              </div>
            ) : null}
          </SectionCard>
        </div>

        {/* Right: Sticky Live Preview */}
        <aside className="xl:sticky xl:top-20">
          <LandingLivePreview
            brandName={brandName}
            brandPhone={brandPhone}
            product={selectedProduct}
            config={form.config}
            ctaLabel={form.cta_label}
            offerText={form.offer_text}
            heroImagePath={form.hero_image_path}
            videoUrl={form.video_url}
            fontClassName={fontClassName}
          />
        </aside>
      </div>
    </form>
  );
}
