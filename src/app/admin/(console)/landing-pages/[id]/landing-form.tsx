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
  History,
  ImagePlus,
  LayoutGrid,
  Megaphone,
  Palette,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Video,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { PictureField, stillUploading, WAIT_FOR_PICTURE } from "@/components/admin/picture-field";
import { SHAPES as PHOTO_SHAPES } from "@/components/admin/photo-editor";
import { FEATURE_ICON_LABELS, TRUST_ICON_LABELS } from "@/components/landing/landing-icons";
import { RichTextEditor } from "@/components/landing/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BUILTIN_SECTIONS,
  DEFAULT_THEME,
  DEFAULT_TRUST_ITEMS,
  LANDING_THEME_PRESETS,
  readableTextColor,
  type FeatureIcon,
  type LandingConfig,
  type LandingFeature,
  type LayoutSection,
  type PricingTier,
  type TrustIcon,
  type TrustItem,
} from "@/lib/landing/config";
import { blankSection, resolveLayout, SECTION_LABELS, SHOW_FLAG, sectionOn } from "@/lib/landing/layout";
import { contrastRatio } from "@/lib/landing/section-style";
import { HERO_ID, type TypoKey } from "@/lib/landing/typography";
import { showToast } from "@/lib/stores/toast";
import type { LandingFormValue } from "@/lib/landing/form-value";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { cn } from "@/lib/utils";
import {
  discardLandingDraft,
  publishLandingPage,
  restoreLandingVersion,
  saveLandingDraft,
  unpublishLandingPage,
  type LandingSaveState,
} from "../actions";
import { CreateLandingProduct } from "./create-product";
import { areaCls, ColorInput, fieldCls, makeId, SectionCard } from "./form-bits";
import { LandingBannersEditor } from "./landing-banners";
import { LandingCampaignEditor } from "./landing-campaign";
import { LandingHistory, type LandingVersion } from "./landing-history";
import { LandingLayoutEditor } from "./landing-layout";
import { LandingOffersEditor } from "./landing-offers";
import { LandingReviewsEditor } from "./landing-reviews";
import { LandingTypographyEditor, TextStyle, withStyle } from "./landing-typography";
import { LandingLivePreview, type PreviewProduct } from "./live-preview";
import { PanelActions, PanelContext } from "./panel-actions";
import { OptionalColor, RichField, SectionLook } from "./section-options";
import { ShowcasePictures } from "./showcase-pictures";

type Builtin = (typeof BUILTIN_SECTIONS)[number];

/** The words a new package starts with. They follow the quantity until staff write their own. */
const packWords = (n: number) =>
  n === 1 ? { label: "1 Pack", subtitle: "Single item" } : { label: `${n} Pack Offer`, subtitle: `Bundle of ${n}` };

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const SHAPES = [
  [
    "radius",
    "Corners",
    [
      ["auto", "Standard"],
      ["none", "Square"],
      ["small", "Slightly round"],
      ["large", "Very round"],
    ],
  ],
  [
    "shadow",
    "Shadows",
    [
      ["auto", "Standard"],
      ["none", "None"],
      ["soft", "Soft"],
      ["strong", "Strong"],
    ],
  ],
  [
    "width",
    "Page width",
    [
      ["narrow", "Narrow"],
      ["normal", "Normal"],
      ["wide", "Wide"],
    ],
  ],
  [
    "spacing",
    "Space between sections",
    [
      ["compact", "Small"],
      ["normal", "Normal"],
      ["relaxed", "Large"],
    ],
  ],
  [
    "button_shape",
    "Button shape",
    [
      ["auto", "Rounded"],
      ["square", "Square"],
      ["pill", "Pill"],
    ],
  ],
  [
    "button_hover",
    "Button when pointed at",
    [
      ["lift", "Rises"],
      ["darken", "Darker"],
      ["grow", "Grows"],
      ["none", "No change"],
    ],
  ],
] as const;

export function LandingForm({
  initial,
  products: initialProducts,
  categories,
  canWrite,
  brandName,
  brandPhone,
  logo,
  page,
  fontClassName = "",
}: {
  initial: LandingFormValue;
  products: PreviewProduct[];
  categories: { id: string; name: string; depth?: number }[];
  canWrite: boolean;
  brandName: string;
  brandPhone?: string | null;
  logo: ReactNode;
  /** What is stored now. Updated by the server after every action. */
  page: { published: boolean; draftAt: string | null; liveSlug: string; versions: LandingVersion[] };
  fontClassName?: string;
}) {
  const router = useRouter();
  const [pending, startSave] = useTransition();
  const [message, setMessage] = useState<LandingSaveState | null>(null);
  const [copiedUtm, setCopiedUtm] = useState(false);
  const [utmSource, setUtmSource] = useState("facebook");
  const [utmCampaign, setUtmCampaign] = useState("");

  const formRef = useRef<HTMLFormElement>(null);

  const [form, setForm] = useState<LandingFormValue>(initial);
  /** The content last read from or stored on the server, and the save time of the draft it belongs to. */
  const [saved, setSaved] = useState<LandingFormValue>(initial);
  const [draftAt, setDraftAt] = useState(page.draftAt);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  useUnsavedWarning(dirty && canWrite);
  // Boxes that keep their own text (prices, rich text) are drawn again when other content is loaded.
  const [round, setRound] = useState(0);
  const load = (value: LandingFormValue) => {
    setForm(value);
    setRound((n) => n + 1);
  };

  const [products, setProducts] = useState(initialProducts);
  const [source, setSource] = useState<"existing" | "new">("existing");
  const selectedProduct = products.find((p) => p.id === form.product_id) ?? null;

  const updateCfg = <K extends Exclude<keyof LandingConfig, "blank_hides">>(
    section: K,
    patch: Partial<LandingConfig[K]>,
  ) => {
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

  /** Ids of the sections opened in “Page sections”. */
  const [openSections, setOpenSections] = useState<ReadonlySet<string>>(new Set());
  const openSection = (id: string, on: boolean) =>
    setOpenSections((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /** Sections and their older on/off switches always change together, or one of them would keep a section hidden. */
  const setSections = (sections: LayoutSection[], show: Partial<LandingConfig["sections"]>) =>
    setForm((p) => ({
      ...p,
      show_reviews: show.show_reviews ?? p.show_reviews,
      config: {
        ...p.config,
        layout: { sections },
        sections: { ...p.config.sections, ...show },
        // An older third switch, which has no box of its own.
        trust: { ...p.config.trust, enabled: show.show_trust || p.config.trust.enabled },
      },
    }));
  const layout = resolveLayout(form.config);
  const sectionShown = (type: Builtin) => {
    const s = layout.find((x) => x.type === type);
    return (
      Boolean(s && sectionOn(form.config, s)) &&
      (type !== "reviews" || form.show_reviews) &&
      (type !== "trust" || form.config.trust.enabled)
    );
  };
  const showSection = (type: Builtin, on: boolean) =>
    setSections(
      layout.some((s) => s.type === type)
        ? layout.map((s) => (s.type === type ? { ...s, enabled: on } : s))
        : [...layout, blankSection(type, type, on)],
      { [SHOW_FLAG[type]]: on },
    );
  /** The action row of a built-in section's own part of the editor. */
  const sectionActions = (type: Builtin) => {
    const present = layout.some((s) => s.type === type);
    const label = SECTION_LABELS[type];
    return (
      <>
        <PanelActions
          name={label}
          preview={`[data-section="${type}"]`}
          shown={sectionShown(type)}
          onShow={(on) => showSection(type, on)}
          onDelete={
            present
              ? () => {
                  if (!window.confirm(`Delete “${label}” from the page? Tick Show to put it back.`)) return;
                  setSections(
                    layout.filter((s) => s.type !== type),
                    { [SHOW_FLAG[type]]: false },
                  );
                }
              : undefined
          }
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8"
          disabled={!present}
          aria-label={`Texts and design of ${label}`}
          onClick={() => {
            openSection(type, true);
            // After the section has opened.
            setTimeout(() => document.getElementById(`edit-${type}`)?.scrollIntoView({ behavior: "smooth" }), 50);
          }}
        >
          <Palette className="mr-1 size-3.5" aria-hidden /> Texts and design
        </Button>
      </>
    );
  };
  /** Size, colour and style of a kind of text on the whole page, next to the text itself. */
  const pageStyle = (key: TypoKey, label: string, noAlign = false) => (
    <TextStyle
      id={`text-${key}`}
      label={label}
      value={form.config.typography[key]}
      canWrite={canWrite}
      noAlign={noAlign}
      onChange={(st) =>
        setForm((p) => ({
          ...p,
          config: { ...p.config, typography: withStyle(p.config.typography, key, st) },
        }))
      }
    />
  );
  const heroStyle = (part: "body" | "button", label: string) => (
    <TextStyle
      id={`hero-${part}`}
      label={label}
      value={form.config.hero.text_styles[part]}
      canWrite={canWrite}
      noAlign={part === "button"}
      onChange={(st) => updateCfg("hero", { text_styles: withStyle(form.config.hero.text_styles, part, st) })}
    />
  );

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

  /** The same rule as checkout: the package is free to deliver, or enough pieces of the product are. */
  const deliveryIsFree = (t: PricingTier) => {
    const v = selectedProduct?.variants.find((x) => x.id === t.variant_id) ?? selectedProduct?.variants[0];
    const from = v?.free_delivery ? 1 : selectedProduct?.free_delivery_min_qty;
    return Boolean(from && t.quantity >= from);
  };

  const addTier = () => {
    const firstVar = selectedProduct?.variants[0];
    const tierCount = form.config.pricing.tiers.length + 1;
    const tier: PricingTier = {
      id: makeId("tier"),
      ...packWords(tierCount),
      badge: "",
      variant_id: firstVar?.id ?? "",
      quantity: tierCount,
      free_delivery_badge: false,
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

  /** Stores the form as a draft. Returns the page id and draft time to publish, or null when it was refused. */
  const store = async (announce = true) => {
    const { config, ...rest } = form;
    const res = await saveLandingDraft(
      {
        ...rest,
        show_reviews: form.show_reviews && config.sections.show_reviews,
        faqs: form.faqs.filter((f) => f.q.trim() && f.a.trim()),
        config: {
          ...config,
          features: { ...config.features, items: config.features.items.filter((f) => f.title.trim()) },
          trust: { ...config.trust, items: config.trust.items.filter((t) => t.title.trim()) },
        },
      },
      draftAt,
    );
    if (announce || res.error) setMessage(res);
    // The Save buttons sit far down the page, where the message on top is out of sight.
    if (announce && res.ok) showToast({ title: res.ok });
    if (res.error) formRef.current?.scrollIntoView({ block: "start" });
    if (res.error || !res.id) return null;
    setSaved(form);
    setDraftAt(res.draftAt ?? null);
    return { id: res.id, draftAt: res.draftAt ?? null };
  };

  const done = (id: string) => (form.id ? router.refresh() : router.replace(`/admin/landing-pages/${id}`));
  const FAILED: LandingSaveState = { error: "Couldn't reach the server. Your text is still here, try again." };
  const run = (work: () => Promise<void>) =>
    startSave(async () => {
      setMessage(null);
      if (stillUploading(formRef.current)) return setMessage({ error: WAIT_FOR_PICTURE });
      try {
        await work();
      } catch {
        setMessage(FAILED);
      }
    });

  const saveDraft = (e?: React.FormEvent) => {
    e?.preventDefault();
    run(async () => {
      const r = await store();
      if (r) done(r.id);
    });
  };

  const publish = () => {
    if (!formRef.current?.reportValidity()) return;
    const moved = page.published && form.slug !== page.liveSlug;
    const text = moved
      ? `Publish now? The page moves to /lp/${form.slug}. The old link /lp/${page.liveSlug}, also in running ads, will stop working.`
      : "Publish now? Visitors will see this content straight away.";
    if (!window.confirm(text)) return;
    run(async () => {
      const r = dirty || !form.id ? await store(false) : { id: form.id, draftAt };
      if (!r) return;
      const res = await publishLandingPage(r.id, r.draftAt);
      setMessage(res);
      if (!res.error) setDraftAt(null);
      done(r.id);
    });
  };

  const takeOffline = () => {
    if (!form.id || !window.confirm("Take this page offline? Its link, also in running ads, will stop working."))
      return;
    const id = form.id;
    run(async () => {
      setMessage(await unpublishLandingPage(id));
      router.refresh();
    });
  };

  const discardDraft = () => {
    if (!form.id || !draftAt || !window.confirm("Delete the unpublished draft and go back to the published page?"))
      return;
    const id = form.id;
    run(async () => {
      const res = await discardLandingDraft(id, draftAt);
      setMessage(res);
      if (!res.value) return;
      setDraftAt(null);
      setSaved(res.value);
      load(res.value);
      router.refresh();
    });
  };

  const restore = (v: LandingVersion, mode: "live" | "editor") => {
    const text =
      mode === "live"
        ? `Put version ${v.version} back online now? Visitors will see it straight away.`
        : `Open version ${v.version} in the editor?${dirty ? " Your unsaved changes will be replaced." : ""}`;
    if (!form.id || !window.confirm(text)) return;
    const id = form.id;
    run(async () => {
      const res = await restoreLandingVersion(id, v.id, mode);
      setMessage(res);
      if (res.error) return;
      if (res.value) return load(res.value);
      // Without a draft the editor shows the published page, so it follows the version now online.
      if (!draftAt && !dirty) {
        const opened = await restoreLandingVersion(id, v.id, "editor");
        if (opened.value) {
          setSaved(opened.value);
          load(opened.value);
        }
      }
      router.refresh();
    });
  };

  const liveVersion = page.published ? (page.versions[0]?.version ?? null) : null;

  return (
    <PanelContext value={{ canWrite, canSave: canWrite && (dirty || !form.id), pending }}>
      <form ref={formRef} onSubmit={saveDraft} className="scroll-mt-20 space-y-5">
        <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border bg-card/95 px-4 py-3 shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-bold sm:text-lg">{form.id ? "Edit landing page" : "New landing page"}</h1>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold",
                page.published ? "bg-emerald-100 text-emerald-800" : "bg-secondary text-muted-foreground",
              )}
            >
              {page.published ? "Online" : "Offline"}
            </span>
            {dirty ? (
              <span
                className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900"
                role="status"
              >
                Unsaved changes
              </span>
            ) : draftAt ? (
              <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-900" role="status">
                Draft not published
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dirty ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => window.confirm("Undo all changes since the last save?") && load(saved)}
              >
                <RotateCcw className="mr-1.5 size-3.5" />
                Undo changes
              </Button>
            ) : null}
            {form.id ? (
              <Button asChild type="button" variant="outline" size="sm">
                <a href={`/lp/${page.liveSlug}?preview=1`} target="_blank" rel="noreferrer">
                  <ExternalLink className="mr-1.5 size-3.5" />
                  {draftAt ? "Preview draft" : "Preview"}
                </a>
              </Button>
            ) : null}
            <Button type="submit" variant="outline" size="sm" disabled={pending || !canWrite || (!dirty && !!form.id)}>
              {pending ? "Working…" : "Save draft"}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={pending || !canWrite || (page.published && !dirty && !draftAt)}
              onClick={publish}
            >
              Publish
            </Button>
          </div>
        </div>

        {message?.error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
          >
            {message.error}
          </p>
        ) : message?.ok ? (
          <p
            role="status"
            className="rounded-lg border border-emerald-500/30 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
          >
            {message.ok}
          </p>
        ) : null}

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
          {/* Left: All Builder Sections */}
          <div className="space-y-5">
            {/* Product & URL Basics */}
            <SectionCard
              icon={LayoutGrid}
              title="Product & Page Settings"
              subtitle="Link this landing page to a product in your catalog"
              action={<PanelActions name="Page settings" />}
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
                    Browser title <span className="text-destructive">*</span>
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

            <SectionCard
              icon={Search}
              title="Search and sharing"
              subtitle="How the page looks on Google, Facebook and WhatsApp"
              action={<PanelActions name="Search and sharing" />}
            >
              <div className="space-y-1">
                <Label htmlFor="lp-seo-desc">Description (optional)</Label>
                <textarea
                  id="lp-seo-desc"
                  rows={2}
                  className={areaCls}
                  value={form.config.seo.meta_description}
                  onChange={(e) => updateCfg("seo", { meta_description: e.target.value })}
                  disabled={!canWrite}
                  maxLength={300}
                  placeholder="Empty uses the hero subtitle"
                />
                <p className="text-[11px] text-muted-foreground">
                  {form.config.seo.meta_description.length} characters. Google usually shows about 155.
                </p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="lp-og-title">Title when shared (optional)</Label>
                <Input
                  id="lp-og-title"
                  value={form.config.seo.og_title}
                  onChange={(e) => updateCfg("seo", { og_title: e.target.value })}
                  disabled={!canWrite}
                  maxLength={120}
                  placeholder="Empty uses the hero title"
                />
              </div>
              <PictureField
                area="landing"
                label="Picture when shared"
                hint="Best at 1200 × 630. Empty uses the banner picture."
                value={form.config.seo.og_image_path}
                shapes={[...PHOTO_SHAPES, { label: "Share picture 1.91:1", value: 1200 / 630 }]}
                disabled={!canWrite}
                onChange={(p) => updateCfg("seo", { og_image_path: p.path })}
              />
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={form.config.seo.index}
                  disabled={!canWrite}
                  onChange={(e) => updateCfg("seo", { index: e.target.checked })}
                />
                <span>
                  Let Google list this page
                  <span className="block text-xs text-muted-foreground">
                    Leave this off for ad pages that repeat a product page, so the two don&apos;t compete.
                  </span>
                </span>
              </label>
              {form.config.seo.index ? (
                <label className="grid gap-1 text-xs">
                  Main address for search engines
                  <select
                    className={fieldCls}
                    value={form.config.seo.canonical}
                    disabled={!canWrite}
                    onChange={(e) => updateCfg("seo", { canonical: e.target.value as "self" | "product" })}
                  >
                    <option value="self">This landing page</option>
                    <option value="product">The product page in the shop</option>
                  </select>
                </label>
              ) : null}
            </SectionCard>

            {/* 📢 Top Header Section */}
            <SectionCard
              icon={Megaphone}
              title="Top Header Section"
              subtitle="Announcement bar, logo, and direct call button"
              action={
                <PanelActions
                  name="Announcement"
                  preview={"[data-lp=topper]"}
                  shown={form.config.header.show_topper}
                  onShow={(show_topper) => updateCfg("header", { show_topper })}
                  onDelete={
                    form.config.header.topper_message
                      ? () => {
                          if (window.confirm("Delete the announcement text?"))
                            updateCfg("header", { topper_message: "" });
                        }
                      : undefined
                  }
                />
              }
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

              {pageStyle("topper", "Announcement")}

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
              id="card-hero"
              icon={Sparkles}
              title="Hero Section"
              subtitle="Main headline, subtitle, CTA button, and WhatsApp order link"
              action={
                <PanelActions
                  name="Hero"
                  preview={`[data-sec="${HERO_ID}"]`}
                  shown={form.config.hero.enabled}
                  onShow={(enabled) => updateCfg("hero", { enabled })}
                />
              }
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

              {pageStyle("badge", "Badge", true)}

              <div className="space-y-1.5">
                <Label htmlFor="lp-hero-title">
                  Hero Title <span className="text-destructive">*</span> (Rich Text)
                </Label>
                <RichTextEditor
                  key={round}
                  id="lp-hero-title"
                  label="Hero title"
                  value={form.config.hero.title_html ?? ""}
                  onChange={(html) => updateCfg("hero", { title_html: html })}
                  placeholder="আপনার প্রোডাক্টের আকর্ষণীয় শিরোনাম লিখুন..."
                  minHeight="min-h-20"
                  compact
                  disabled={!canWrite}
                />
              </div>
              {pageStyle("headline", "Hero title")}

              <RichField
                key={`sub-${round}`}
                id="lp-hero-sub"
                title="Hero Subtitle (Rich Text)"
                label="Hero subtitle"
                value={form.config.hero.subtitle_html ?? ""}
                onChange={(html) => updateCfg("hero", { subtitle_html: html })}
                minHeight="min-h-24"
                canWrite={canWrite}
              >
                {pageStyle("subheadline", "Hero subtitle")}
              </RichField>

              <RichField
                key={`desc-${round}`}
                id="lp-hero-desc"
                title="Hero Description (Rich Text)"
                label="Hero description"
                value={form.config.hero.description_html}
                onChange={(html) => updateCfg("hero", { description_html: html })}
                minHeight="min-h-24"
                canWrite={canWrite}
              >
                {heroStyle("body", "Hero description")}
              </RichField>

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
                  <p className="text-[11px] text-muted-foreground">
                    Also the text of the button that places the order.
                  </p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lp-cta-url">Hero button link</Label>
                  <Input
                    id="lp-cta-url"
                    value={form.config.hero.button_url}
                    onChange={(e) => updateCfg("hero", { button_url: e.target.value })}
                    disabled={!canWrite}
                    maxLength={500}
                    placeholder="#order, /products or https://…"
                  />
                  <label className="flex items-center gap-2 pt-1 text-xs">
                    <input
                      type="checkbox"
                      checked={form.config.hero.show_button}
                      onChange={(e) => updateCfg("hero", { show_button: e.target.checked })}
                      disabled={!canWrite}
                    />
                    Show the order button in the hero
                  </label>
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
                    value={form.config.hero.whatsapp_label}
                    onChange={(e) => updateCfg("hero", { whatsapp_label: e.target.value })}
                    disabled={!canWrite}
                    maxLength={50}
                    placeholder="Empty: no WhatsApp button"
                  />
                </div>
              </div>
              {pageStyle("offer", "Offer text")}
              {heroStyle("button", "Hero button")}
              <OptionalColor
                id="lp-hero-button-bg"
                label="Own colour for the hero button"
                value={form.config.hero.style.button_bg}
                start="#006B43"
                disabled={!canWrite}
                onChange={(button_bg) => updateCfg("hero", { style: { ...form.config.hero.style, button_bg } })}
              />
              <details className="rounded-lg border bg-secondary/10">
                <summary className="cursor-pointer px-3 py-2 text-xs font-medium">
                  Hero background, spacing and alignment
                </summary>
                <div className="px-3 pb-3">
                  <SectionLook
                    section={{ ...blankSection("text", HERO_ID), style: form.config.hero.style }}
                    canWrite={canWrite}
                    pageBg={form.config.theme.bg_color}
                    isHero
                    onChange={(p) => p.style && updateCfg("hero", { style: p.style })}
                  />
                </div>
              </details>
            </SectionCard>

            {/* 🎬 Media Section */}
            <SectionCard
              id="card-media"
              icon={Video}
              title="Media Section (Banner Image OR YouTube Video)"
              subtitle="Add a banner image, a YouTube/Facebook video, or both"
              action={sectionActions("media")}
            >
              <PictureField
                area="landing"
                label="Banner picture"
                hint="JPG, PNG, WebP or AVIF, best at 1920 × 1080. Empty uses the product's own picture."
                value={form.hero_image_path}
                disabled={!canWrite}
                onChange={(p) => setForm((prev) => ({ ...prev, hero_image_path: p.path }))}
              />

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
              action={
                <PanelActions
                  name="Countdown"
                  preview={"[role=timer]"}
                  shown={form.config.countdown.enabled}
                  onShow={(enabled) => updateCfg("countdown", { enabled })}
                />
              }
            >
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
                      placeholder="Empty: only the clock"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Tick Show to add a countdown to the hero.</p>
              )}
            </SectionCard>

            {/* ✨ Features */}
            <SectionCard
              id="card-features"
              icon={Sparkles}
              title="Features"
              subtitle="Highlight key product benefits with icons and descriptions"
              action={
                <>
                  {sectionActions("features")}
                  <Button type="button" variant="outline" size="sm" onClick={addFeature} disabled={!canWrite}>
                    <Plus className="mr-1 size-3.5" />
                    Add Feature
                  </Button>
                </>
              }
            >
              <div className="space-y-1.5">
                <Label htmlFor="lp-feat-title">Features Section Title (Rich Text)</Label>
                <RichTextEditor
                  key={round}
                  id="lp-feat-title"
                  label="Features section title"
                  value={form.config.features.title_html ?? ""}
                  onChange={(html) => updateCfg("features", { title_html: html })}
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
              id="card-showcase"
              icon={ImagePlus}
              title="Product Showcase"
              subtitle="Multiple product images shown in an interactive lightbox gallery"
              action={sectionActions("showcase")}
            >
              <div className="space-y-1.5">
                <Label htmlFor="lp-showcase-title">Showcase Section Title (Rich Text)</Label>
                <RichTextEditor
                  key={round}
                  id="lp-showcase-title"
                  label="Showcase section title"
                  value={form.config.showcase.title_html ?? ""}
                  onChange={(html) => updateCfg("showcase", { title_html: html })}
                  minHeight="min-h-14"
                  compact
                  disabled={!canWrite}
                />
              </div>

              <fieldset disabled={!canWrite} className="min-w-0 space-y-3">
                <legend className="sr-only">Showcase pictures</legend>
                {form.config.showcase.images.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                    Leave empty to automatically showcase the selected product’s own gallery images.
                  </p>
                ) : null}
                <ShowcasePictures
                  images={form.config.showcase.images}
                  onChange={(images) => updateCfg("showcase", { images })}
                />
              </fieldset>
            </SectionCard>

            {/* Banners */}
            <SectionCard
              icon={Megaphone}
              title="Banners"
              subtitle="Several banners with their own position, screens and schedule (Dhaka time)"
              action={<PanelActions name="Banners" preview="[data-banner]" />}
            >
              <LandingBannersEditor
                items={form.config.banners.items}
                onChange={(items) => updateCfg("banners", { items })}
                canWrite={canWrite}
              />
            </SectionCard>

            {/* Landing-only product text */}
            <SectionCard
              id="card-description"
              icon={Tag}
              title="Product text for this page only"
              subtitle="Replaces the product name and description on this landing page. The store product is not changed"
              action={sectionActions("description")}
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

            <SectionCard
              icon={Clock}
              title="Campaign dates"
              subtitle="When the landing prices, offer text and page countdown are on. Afterwards normal prices return by themselves"
              action={<PanelActions name="Campaign dates" />}
            >
              <LandingCampaignEditor
                value={form.config.campaign}
                canWrite={canWrite}
                onChange={(p) => updateCfg("campaign", p)}
              />
            </SectionCard>

            {/* Landing-only prices */}
            <SectionCard
              icon={Tag}
              title="Landing-page prices"
              subtitle="A price for this page only. The store product price is not changed"
              action={<PanelActions name="Landing-page prices" preview="#order" />}
            >
              <LandingOffersEditor
                key={`${round}:${form.product_id}`}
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
              action={<PanelActions name="Pricing" preview="#order" />}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!canWrite}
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
                  disabled={!canWrite}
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
                      placeholder="Heading above the packages (empty: not shown)"
                      aria-label="Heading above the packages"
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
                      linked to (shown in brackets); names, notes and badges here only change this landing page, never
                      the main product.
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
                              onChange={(e) => {
                                const quantity = Math.max(1, Math.min(10, Number(e.target.value) || 1));
                                const [was, now] = [packWords(tier.quantity), packWords(quantity)];
                                updateTier(idx, {
                                  quantity,
                                  label: tier.label === was.label ? now.label : tier.label,
                                  subtitle: tier.subtitle === was.subtitle ? now.subtitle : tier.subtitle,
                                });
                              }}
                              aria-label="Quantity"
                              disabled={!canWrite}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-destructive"
                              aria-label="Remove package"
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
                            <span className="text-muted-foreground">
                              {deliveryIsFree(tier)
                                ? "Delivery is free: the page says so"
                                : "Delivery is charged (free delivery is set in the product)"}
                            </span>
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
                <>
                  <PanelActions name="Styling" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!canWrite}
                    onClick={() =>
                      window.confirm("Put all colours and shapes back to the standard look?") &&
                      updateCfg("theme", DEFAULT_THEME)
                    }
                  >
                    <RotateCcw className="mr-1 size-3.5" />
                    Reset
                  </Button>
                </>
              }
            >
              <div className="flex flex-wrap gap-2">
                {LANDING_THEME_PRESETS.map((preset) => {
                  const active = form.config.theme.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={!canWrite}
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
                <ColorInput
                  id="lp-muted-color"
                  label="Soft Text Color"
                  hint="Small and supporting text"
                  value={form.config.theme.muted_color}
                  onChange={(v) => updateCfg("theme", { preset: "custom", muted_color: v })}
                  disabled={!canWrite}
                />
                {(
                  [
                    ["secondary_color", "Secondary colour (badges)", "#0F766E"],
                    ["price_color", "Price colour", "#C81E1E"],
                    ["border_color", "Border colour", "#D5DED9"],
                  ] as const
                ).map(([key, label, start]) => (
                  <OptionalColor
                    key={key}
                    id={`lp-${key}`}
                    label={label}
                    value={form.config.theme[key]}
                    start={start}
                    disabled={!canWrite}
                    onChange={(v) => updateCfg("theme", { [key]: v })}
                  />
                ))}
              </div>
              {contrastRatio(form.config.theme.cta_bg_color, form.config.theme.cta_text_color) < 4.5 ? (
                <p role="status" className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
                  The order button text is hard to read on this colour.
                </p>
              ) : null}
              <div className="grid gap-3 border-t pt-4 sm:grid-cols-3">
                {SHAPES.map(([key, label, options]) => (
                  <label key={key} className="grid gap-1 text-xs">
                    {label}
                    <select
                      className={fieldCls}
                      value={form.config.theme[key]}
                      disabled={!canWrite}
                      onChange={(e) => updateCfg("theme", { [key]: e.target.value } as Partial<LandingConfig["theme"]>)}
                    >
                      {options.map(([v, t]) => (
                        <option key={v} value={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </SectionCard>

            {/* Typography */}
            <SectionCard
              icon={Palette}
              title="Typography"
              subtitle="Font, size, weight, colour and alignment for each part, separately for phones and larger screens"
              action={<PanelActions name="Typography" />}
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
              action={<PanelActions name="Page sections" />}
            >
              <LandingLayoutEditor
                key={round}
                config={form.config}
                canWrite={canWrite}
                products={products}
                open={openSections}
                onOpen={openSection}
                onChange={({ sections, show }) => setSections(sections, show)}
              />
            </SectionCard>

            {/* 🛡️ Trust Strip & Urgency */}
            <SectionCard
              id="card-trust"
              icon={ShieldCheck}
              title="Trust Badges & Section Visibility"
              subtitle="Toggle sections and edit guarantee badges"
              action={sectionActions("trust")}
            >
              <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                {BUILTIN_SECTIONS.map((type) => (
                  <label
                    key={type}
                    className="flex items-center gap-2 rounded-md border bg-secondary/20 px-3 py-2 text-xs font-medium"
                  >
                    <input
                      type="checkbox"
                      checked={sectionShown(type)}
                      onChange={(e) => showSection(type, e.target.checked)}
                      disabled={!canWrite}
                    />
                    {SECTION_LABELS[type]}
                  </label>
                ))}
                {(
                  [
                    ["show_sticky_bar", "Sticky Mobile Bar"],
                    ["show_stock_urgency", "Urgency Line"],
                    ["show_delivery_time", "Delivery time line"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-md border bg-secondary/20 px-3 py-2 text-xs font-medium"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(form.config.sections[key])}
                      onChange={(e) => updateCfg("sections", { [key]: e.target.checked })}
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
                    disabled={!canWrite}
                    onClick={() =>
                      window.confirm("Replace the badges with the standard ones?") &&
                      updateCfg("trust", { items: DEFAULT_TRUST_ITEMS })
                    }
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
                      aria-label="Remove trust badge"
                      onClick={() =>
                        updateCfg("trust", { items: form.config.trust.items.filter((_, idx) => idx !== i) })
                      }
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
              id="card-faq"
              icon={HelpCircle}
              title="Frequently Asked Questions"
              subtitle="Answer common buyer objections right below the order form"
              action={
                <>
                  {sectionActions("faq")}
                  <Button type="button" variant="outline" size="sm" onClick={addFaq} disabled={!canWrite}>
                    <Plus className="mr-1 size-3.5" />
                    Add FAQ
                  </Button>
                </>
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
                          aria-label="Remove question"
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
              id="card-reviews"
              icon={Sparkles}
              title="Customer Reviews"
              subtitle="Add, edit, publish and reorder the reviews shown on this page"
              action={sectionActions("reviews")}
            >
              <LandingReviewsEditor
                items={form.config.reviews.items}
                canWrite={canWrite}
                onChange={(items) => updateCfg("reviews", { items })}
              />
            </SectionCard>

            {/* 🦶 Footer Section */}
            <SectionCard
              icon={Eye}
              title="Footer Section"
              subtitle="Show or hide footer and add custom text"
              action={
                <PanelActions
                  name="Footer"
                  preview="[data-lp=footer]"
                  shown={form.config.footer.show}
                  onShow={(show) => updateCfg("footer", { show })}
                  onDelete={
                    form.config.footer.custom_text
                      ? () => {
                          if (window.confirm("Delete the footer text?")) updateCfg("footer", { custom_text: "" });
                        }
                      : undefined
                  }
                />
              }
            >
              <div className="flex flex-wrap gap-6">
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

            {form.id ? (
              <SectionCard icon={History} title="History" subtitle="Every publish is kept. Go back to any of them">
                <LandingHistory
                  versions={page.versions}
                  liveVersion={liveVersion}
                  busy={pending}
                  canWrite={canWrite}
                  onRestore={restore}
                />
                {canWrite ? (
                  <div className="flex flex-wrap gap-2">
                    {draftAt && page.published ? (
                      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={discardDraft}>
                        Discard draft
                      </Button>
                    ) : null}
                    {page.published ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-destructive"
                        disabled={pending}
                        onClick={takeOffline}
                      >
                        Take page offline
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </SectionCard>
            ) : null}
          </div>

          {/* Right: Sticky Live Preview */}
          <aside className="xl:sticky xl:top-34">
            <LandingLivePreview
              form={form}
              product={selectedProduct}
              brandName={brandName}
              brandPhone={brandPhone}
              logo={logo}
              fontClassName={fontClassName}
            />
          </aside>
        </div>
      </form>
    </PanelContext>
  );
}
