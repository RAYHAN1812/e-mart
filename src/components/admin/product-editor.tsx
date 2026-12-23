"use client";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  EyeOff,
  ImagePlus,
  Layers,
  Package,
  Plus,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveProduct, uploadProductImage, type ProductInput } from "@/app/admin/(console)/products/actions";
import { Button } from "@/components/ui/button";
import type { EditableProduct, Option } from "@/lib/admin/catalog";
import { detectPricingMode, parseTakaToPaisa, productSchema, type PricingMode } from "@/lib/admin/product-validation";
import {
  buttonStyleCss,
  cleanStyles,
  SIZE_MAX,
  SIZE_MIN,
  STYLE_KEYS,
  STYLE_META,
  styleCss,
  type StyleKey,
  type TextStyle,
  type TextStyles,
} from "@/lib/catalog/text-style";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { sendPhoto } from "@/lib/photo-upload";
import { cn } from "@/lib/utils";

type VariantDraft = {
  id?: string;
  sku: string;
  title: string;
  options: string;
  /** Package quantity (stored in options._qty). */
  qty: string;
  /** Additional package info shown under the title (stored in options._note). */
  note: string;
  /** Highlight badge text (stored in options._badge). */
  badge: string;
  /** Package-level free delivery toggle (stored in options._free_delivery). */
  free: boolean;
  price: string;
  compare: string;
  cost: string;
  is_default: boolean;
  threshold: string;
  track: boolean;
  on_hand?: number;
  reserved?: number;
  initial: string;
};

const takaStr = (p: number | null | undefined) => (p == null ? "" : String(p / 100));
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

const parseOptions = (s: string): Record<string, string> =>
  Object.fromEntries(
    s
      .split(",")
      .map((p) => p.split(":").map((x) => x.trim()))
      .filter((p) => p.length === 2 && p[0] && p[1] && !p[0].startsWith("_")),
  );

const optionsStr = (o: Record<string, string>) =>
  Object.entries(o)
    .filter(([k]) => !k.startsWith("_"))
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");

const field =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Labeled({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("grid gap-1 text-xs font-medium text-foreground sm:text-sm sm:font-normal", className)}>
      <span>{label}</span>
      {children}
      {hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

function isStyleCustomized(st?: TextStyle): boolean {
  if (!st) return false;
  return Object.keys(st).length > 0;
}

function formatSkuBase(slug: string, fallback: string): string {
  const base = (slug || fallback || "ITEM")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return base || "ITEM";
}

export function ProductEditor({
  product,
  categories,
  brands,
  canSetStock,
}: {
  product: EditableProduct | null;
  categories: Option[];
  brands: Option[];
  canSetStock: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const initialMode: PricingMode = product ? detectPricingMode(product.package_select, product.variants) : "single";
  const initialFreeDelivery =
    product != null &&
    product.delivery_fee_inside === 0 &&
    product.delivery_fee_outside === 0 &&
    (product.extra_delivery_fee ?? 0) === 0;

  const [pricingMode, setPricingMode] = useState<PricingMode>(initialMode);
  const [deliveryEnabled, setDeliveryEnabled] = useState(!initialFreeDelivery);
  const [openStyleKeys, setOpenStyleKeys] = useState<Record<string, boolean>>({ name: true });

  const [p, setP] = useState(() => ({
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    slugTouched: !!product,
    category_id: product?.category_id ?? "",
    brand_id: product?.brand_id ?? "",
    short_description: product?.short_description ?? "",
    description: product?.description ?? "",
    status: product?.status ?? "draft",
    is_featured: product?.is_featured ?? false,
    text_style: (product?.text_style ?? {}) as TextStyles,
    status_line: product?.status_line ?? "",
    estimated_delivery_line: product?.estimated_delivery_line ?? "",
    warranty: product?.warranty ?? "",
    delivery_note: product?.delivery_note ?? "",
    extra_delivery_fee: takaStr(product?.extra_delivery_fee ?? 0),
    delivery_fee_inside: takaStr(product?.delivery_fee_inside),
    delivery_fee_outside: takaStr(product?.delivery_fee_outside),
    free_delivery_min_qty: product?.free_delivery_min_qty ? String(product.free_delivery_min_qty) : "",
    seo_title: product?.seo_title ?? "",
    seo_description: product?.seo_description ?? "",
  }));

  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    (product?.variants.length ? product.variants : [null]).map((v) => ({
      id: v?.id,
      sku: v?.sku ?? "",
      title: v?.title ?? "Default",
      options: v ? optionsStr(v.options) : "",
      qty: v?.options._qty ?? "",
      note: v?.options._note ?? "",
      badge: v?.options._badge ?? "",
      free: v?.options._free_delivery === "1",
      price: takaStr(v?.price),
      compare: takaStr(v?.compare_at_price),
      cost: takaStr(v?.cost_price),
      is_default: v?.is_default ?? true,
      threshold: String(v?.low_stock_threshold ?? 5),
      track: v?.track_inventory ?? true,
      on_hand: v?.on_hand,
      reserved: v?.reserved,
      initial: "",
    })),
  );

  const [images, setImages] = useState(product?.images ?? []);
  const [specs, setSpecs] = useState(product?.specs ?? []);
  const [newImage, setNewImage] = useState("");
  const [uploading, setUploading] = useState(false);

  const isPackageMode = pricingMode === "package" || pricingMode === "quantity";

  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) => {
    setSaved(false);
    setError(null);
    setP((s) => ({ ...s, [k]: v, ...(k === "name" && !s.slugTouched ? { slug: slugify(String(v)) } : {}) }));
  };

  const setVariant = (i: number, patch: Partial<VariantDraft>) => {
    setSaved(false);
    setError(null);
    setVariants((vs) =>
      vs.map((v, j) => (j === i ? { ...v, ...patch } : patch.is_default ? { ...v, is_default: false } : v)),
    );
  };

  const move = <T,>(list: T[], i: number, d: number) => {
    const next = [...list];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    return next;
  };

  const switchMode = (nextMode: PricingMode) => {
    setSaved(false);
    setError(null);
    setPricingMode(nextMode);
    if (nextMode === "quantity") {
      setVariants((vs) =>
        vs.map((v, idx) => ({
          ...v,
          qty: v.qty || String(idx + 1),
          title: v.title === "Default" || !v.title.trim() ? `${idx + 1} পিস` : v.title,
        })),
      );
    } else if (nextMode === "package") {
      setVariants((vs) =>
        vs.map((v, idx) => ({
          ...v,
          title: v.title === "Default" || !v.title.trim() ? `প্যাকেজ ${idx + 1}` : v.title,
        })),
      );
    }
  };

  const addQuantityPresets = () => {
    setSaved(false);
    setError(null);
    const first = variants[0];
    const baseSku = formatSkuBase(p.slug, p.name);
    const basePrice = parseTakaToPaisa(first?.price ?? "");
    const unitTaka = basePrice && Number.isFinite(basePrice) && basePrice > 0 ? basePrice / 100 : 0;

    setPricingMode("quantity");
    setVariants(
      [1, 2, 3].map((qty, idx) => ({
        sku: `${baseSku}-${qty}PCS`,
        title: `${qty} পিস`,
        options: "",
        qty: String(qty),
        note: qty === 1 ? "" : qty === 2 ? "একসাথে ২টি নিলে সাশ্রয়" : "সবচেয়ে জনপ্রিয় ফ্যামিলি কম্বো",
        badge: qty === 3 ? "Best Value" : "",
        free: qty >= 3,
        price: unitTaka ? String(Math.round(unitTaka * qty * (qty === 1 ? 1 : qty === 2 ? 0.95 : 0.9))) : "",
        compare: unitTaka && qty > 1 ? String(Math.round(unitTaka * qty)) : "",
        cost: first?.cost ?? "",
        is_default: idx === 0,
        threshold: first?.threshold ?? "5",
        track: first?.track ?? true,
        initial: first?.initial ?? "",
      })),
    );
  };

  const addVariantOrPackage = () => {
    setSaved(false);
    setError(null);
    setVariants((vs) => {
      const first = vs[0];
      const taken = new Set(vs.map((v) => v.sku.toLowerCase()));
      const baseSku = first?.sku ? first.sku.replace(/-\d+(?:PCS)?$/i, "") : formatSkuBase(p.slug, p.name);
      let n = vs.length + 1;
      let sku = `${baseSku}-${n}`;
      while (taken.has(sku.toLowerCase())) {
        n++;
        sku = `${baseSku}-${n}`;
      }
      const nextQty = pricingMode === "quantity" ? Math.max(0, ...vs.map((v) => Number(v.qty) || 0)) + 1 : null;
      return [
        ...vs,
        {
          sku,
          title:
            pricingMode === "quantity" && nextQty
              ? `${nextQty} পিস`
              : pricingMode === "package"
                ? `প্যাকেজ ${vs.length + 1}`
                : "",
          options: pricingMode === "single" ? (first?.options ?? "") : "",
          qty: nextQty ? String(nextQty) : "",
          note: "",
          badge: "",
          free: false,
          price: first?.price ?? "",
          compare: first?.compare ?? "",
          cost: first?.cost ?? "",
          is_default: false,
          threshold: first?.threshold ?? "5",
          track: first?.track ?? true,
          initial: first?.initial ?? "",
        },
      ];
    });
  };

  const toggleDeliveryEnabled = (enabled: boolean) => {
    setSaved(false);
    setError(null);
    setDeliveryEnabled(enabled);
    if (!enabled) {
      setP((s) => ({
        ...s,
        delivery_fee_inside: "0",
        delivery_fee_outside: "0",
        extra_delivery_fee: "0",
      }));
    } else {
      setP((s) => ({
        ...s,
        delivery_fee_inside: s.delivery_fee_inside.trim() === "0" ? "" : s.delivery_fee_inside,
        delivery_fee_outside: s.delivery_fee_outside.trim() === "0" ? "" : s.delivery_fee_outside,
      }));
    }
  };

  const submit = () => {
    setError(null);
    setSaved(false);

    // Parse & strictly validate all money fields before building ProductInput
    const parsedVariants: ProductInput["variants"] = [];
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      const label = isPackageMode ? `Package ${i + 1}` : `Variant ${i + 1}`;
      const price = parseTakaToPaisa(v.price);
      if (price === null || Number.isNaN(price) || price <= 0) {
        return setError(`${label}: enter a valid selling price greater than 0.`);
      }
      const compare = parseTakaToPaisa(v.compare);
      if (compare !== null && (Number.isNaN(compare) || compare <= 0)) {
        return setError(`${label}: compare-at price must be a valid positive number (or leave blank).`);
      }
      const cost = parseTakaToPaisa(v.cost);
      if (cost !== null && (Number.isNaN(cost) || cost < 0)) {
        return setError(`${label}: cost price must be a valid non-negative number (or leave blank).`);
      }
      const rawQty = v.qty.trim();
      if (isPackageMode && rawQty) {
        const q = Number(rawQty);
        if (!Number.isInteger(q) || q < 1 || q > 1000) {
          return setError(`${label}: package quantity must be a whole number between 1 and 1,000.`);
        }
      }
      if (pricingMode === "quantity" && !rawQty) {
        return setError(`${label}: enter a quantity for quantity-based pricing.`);
      }

      const opts: Record<string, string> = {
        ...parseOptions(v.options),
        ...(isPackageMode && pricingMode === "quantity" ? { _pricing_mode: "quantity" } : {}),
        ...(isPackageMode && rawQty ? { _qty: rawQty } : {}),
        ...(isPackageMode && v.note.trim() ? { _note: v.note.trim() } : {}),
        ...(isPackageMode && v.badge.trim() ? { _badge: v.badge.trim() } : {}),
        ...(isPackageMode && v.free ? { _free_delivery: "1" } : {}),
      };

      parsedVariants.push({
        id: v.id,
        sku: v.sku.trim(),
        title: v.title.trim() || (isPackageMode ? "" : "Default"),
        options: opts,
        price,
        compare_at_price: compare,
        cost_price: cost,
        is_default: v.is_default,
        is_active: true,
        low_stock_threshold: Number(v.threshold) || 0,
        track_inventory: v.track,
        initial_stock: !v.id && v.initial ? Number(v.initial) : undefined,
      });
    }

    const insideFee = deliveryEnabled ? parseTakaToPaisa(p.delivery_fee_inside) : 0;
    const outsideFee = deliveryEnabled ? parseTakaToPaisa(p.delivery_fee_outside) : 0;
    const extraFee = deliveryEnabled ? (parseTakaToPaisa(p.extra_delivery_fee) ?? 0) : 0;

    if (insideFee !== null && (Number.isNaN(insideFee) || insideFee < 0)) {
      return setError("Delivery charge inside Dhaka must be a valid non-negative number.");
    }
    if (outsideFee !== null && (Number.isNaN(outsideFee) || outsideFee < 0)) {
      return setError("Delivery charge outside Dhaka must be a valid non-negative number.");
    }
    if (Number.isNaN(extraFee) || extraFee < 0) {
      return setError("Extra delivery charge must be a valid non-negative number.");
    }

    let minQty: number | null = null;
    if (p.free_delivery_min_qty.trim()) {
      const q = Number(p.free_delivery_min_qty.trim());
      if (!Number.isInteger(q) || q < 2 || q > 99) {
        return setError("Free delivery minimum quantity must be a whole number between 2 and 99.");
      }
      minQty = q;
    }

    const input: ProductInput = {
      id: product?.id,
      name: p.name,
      slug: p.slug,
      category_id: p.category_id,
      brand_id: p.brand_id || null,
      short_description: p.short_description,
      description: p.description,
      status: p.status,
      is_featured: p.is_featured,
      package_select: isPackageMode,
      text_style: cleanStyles(p.text_style),
      status_line: p.status_line,
      estimated_delivery_line: p.estimated_delivery_line,
      warranty: p.warranty,
      delivery_note: p.delivery_note,
      extra_delivery_fee: extraFee,
      delivery_fee_inside: insideFee,
      delivery_fee_outside: outsideFee,
      free_delivery_min_qty: minQty,
      seo_title: p.seo_title,
      seo_description: p.seo_description,
      variants: parsedVariants,
      images,
      specs: specs.filter((s) => s.label.trim() && s.value.trim()),
    };

    const check = productSchema.safeParse(input);
    if (!check.success) {
      return setError(check.error.issues[0]?.message ?? "Please check the highlighted fields.");
    }

    start(async () => {
      const res = await saveProduct(check.data);
      if (res.error) return setError(res.error);
      setSaved(true);
      if (!product && res.savedId) router.replace(`/admin/products/${res.savedId}`);
      else router.refresh();
    });
  };

  const upload = async (file: File) => {
    setUploading(true);
    const res = await sendPhoto(file, uploadProductImage);
    setUploading(false);
    if (res.error) setError(res.error);
    else if (res.path) setImages((im) => [...im, { storage_path: res.path!, alt: "" }]);
  };

  const modeCards: { id: PricingMode; title: string; desc: string; icon: React.ReactNode }[] = [
    {
      id: "single",
      title: "Single-price",
      desc: "One clear price with WhatsApp & Messenger buttons below it.",
      icon: <Tag className="size-4" aria-hidden="true" />,
    },
    {
      id: "package",
      title: "Package-based",
      desc: "Custom bundles with title, note, badge & per-package free delivery.",
      icon: <Package className="size-4" aria-hidden="true" />,
    },
    {
      id: "quantity",
      title: "Quantity-based",
      desc: "Tiered pricing by quantity (e.g. 1 pc, 2 pcs, 3 pcs) with per-unit savings.",
      icon: <Layers className="size-4" aria-hidden="true" />,
    },
  ];

  // Baseline per-unit price (from tier 1) to display live savings in quantity mode
  const firstTierPrice = parseTakaToPaisa(variants[0]?.price ?? "");
  const firstTierQty = Number(variants[0]?.qty) || 1;
  const baselinePerUnit =
    firstTierPrice && Number.isFinite(firstTierPrice) && firstTierPrice > 0 && firstTierQty >= 1
      ? firstTierPrice / firstTierQty
      : null;

  return (
    <form
      className="grid gap-5 lg:grid-cols-[1.65fr_1fr]"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
    >
      <div className="space-y-5">
        {/* 1. Basics & Descriptions */}
        <Section title="Basics & descriptions">
          <Labeled label="Product name" hint="Bengali or English. Shown cleanly without a white box behind it.">
            <input
              className={cn(field, "font-sans")}
              value={p.name}
              onChange={(e) => set("name", e.target.value)}
              required
              maxLength={200}
              placeholder="যেমন: প্রিমিয়াম অর্গানিক মধু — ১ কেজি"
            />
          </Labeled>
          <Labeled label="Web address (slug)" hint={`sadidmartbd.com/product/${p.slug || "…"}`}>
            <input
              className={field}
              value={p.slug}
              onChange={(e) => {
                set("slug", slugify(e.target.value));
                set("slugTouched", true);
              }}
              required
              placeholder="premium-organic-honey-1kg"
            />
          </Labeled>
          <Labeled
            label="Short description"
            hint={`${p.short_description.length}/500 characters. Used in search previews and fallback text.`}
          >
            <textarea
              className={cn(field, "h-auto py-2 font-sans")}
              rows={2}
              maxLength={500}
              value={p.short_description}
              onChange={(e) => set("short_description", e.target.value)}
              placeholder="সংক্ষিপ্ত পরিচিতি লিখুন…"
            />
          </Labeled>
          <Labeled
            label="Full description (পণ্যের বিস্তারিত)"
            hint="Shown in the পণ্যের বিস্তারিত tab. Write one point per line — each line gets a green ✅ automatically."
          >
            <textarea
              className={cn(field, "h-auto py-2 font-sans leading-relaxed")}
              rows={7}
              maxLength={20000}
              value={p.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder={"প্রতিটি প্যাকেটে থাকছে ৪৮ পিস।\nকাপড় ও আলমারিতে বাজে গন্ধ দূর করে।\n১০০% অরিজিনাল কোয়ালিটি।"}
            />
          </Labeled>
        </Section>

        {/* 2. Product Images */}
        <Section
          title="Images"
          hint="First image is the main cover. When multiple images exist, the gallery slides automatically on mobile and desktop. JPG, PNG, WebP or AVIF, up to 5 MB."
        >
          {images.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {images.map((im, i) => (
                <li key={`${im.storage_path}-${i}`} className="space-y-1.5">
                  <div className="relative aspect-square overflow-hidden rounded-md border bg-secondary">
                    {mediaUrl(im.storage_path) ? (
                      <Image
                        src={mediaUrl(im.storage_path)!}
                        alt=""
                        fill
                        sizes="160px"
                        className="object-cover"
                        unoptimized={im.storage_path.startsWith("http")}
                      />
                    ) : null}
                    {i === 0 ? (
                      <span className="absolute top-1.5 left-1.5 rounded bg-card px-1.5 py-0.5 text-xs font-medium shadow-xs">
                        Main
                      </span>
                    ) : null}
                  </div>
                  <input
                    className={cn(field, "h-8 text-xs")}
                    placeholder="Alt text (describe image)"
                    value={im.alt}
                    onChange={(e) => setImages((l) => l.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                    aria-label={`Alt text for image ${i + 1}`}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="rounded border p-1 hover:bg-secondary disabled:opacity-30"
                      disabled={i === 0}
                      onClick={() => setImages((l) => move(l, i, -1))}
                      aria-label="Move earlier"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className="rounded border p-1 hover:bg-secondary disabled:opacity-30"
                      disabled={i === images.length - 1}
                      onClick={() => setImages((l) => move(l, i, 1))}
                      aria-label="Move later"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className="ml-auto rounded border p-1 text-destructive hover:bg-destructive/5"
                      onClick={() => setImages((l) => l.filter((_, j) => j !== i))}
                      aria-label="Remove image"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm hover:bg-secondary">
              <ImagePlus className="size-4" aria-hidden="true" /> {uploading ? "Uploading…" : "Upload image"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="sr-only"
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
            </label>
            <span className="text-xs text-muted-foreground">or</span>
            <input
              className={cn(field, "w-64")}
              placeholder="Paste an image path or URL"
              value={newImage}
              onChange={(e) => setNewImage(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!newImage.trim()}
              onClick={() => {
                setImages((l) => [...l, { storage_path: newImage.trim(), alt: "" }]);
                setNewImage("");
              }}
            >
              Add
            </Button>
          </div>
        </Section>

        {/* 3. Pricing, Packages & Quantity Tiers */}
        <Section
          title="Pricing & packages"
          hint="Choose how this product is sold. Prices are in Taka (৳) and validated before saving."
        >
          <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Product pricing type">
            {modeCards.map((m) => {
              const active = pricingMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => switchMode(m.id)}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-lg border-2 p-3 text-left transition-all",
                    active ? "border-primary bg-primary/5" : "border-input hover:border-primary/40",
                  )}
                >
                  <span className={cn("flex items-center gap-1.5 text-sm font-semibold", active && "text-primary")}>
                    {m.icon}
                    {m.title}
                  </span>
                  <span className="text-xs leading-snug text-muted-foreground">{m.desc}</span>
                </button>
              );
            })}
          </div>

          {pricingMode === "quantity" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed bg-secondary/40 p-3 text-xs">
              <span className="text-muted-foreground">
                Each tier represents a bundle quantity (e.g. 1 pc, 2 pcs, 3 pcs). Duplicate quantities are blocked.
              </span>
              <Button type="button" variant="outline" size="sm" onClick={addQuantityPresets}>
                Quick setup: 1 / 2 / 3 pcs
              </Button>
            </div>
          ) : null}

          <div className="space-y-3">
            {variants.map((v, i) => {
              const parsedPrice = parseTakaToPaisa(v.price);
              const parsedCompare = parseTakaToPaisa(v.compare);
              const parsedQty = Number(v.qty);
              const priceInvalid =
                v.price.trim() !== "" && (parsedPrice === null || Number.isNaN(parsedPrice) || parsedPrice <= 0);
              const compareInvalid =
                v.compare.trim() !== "" &&
                (parsedCompare === null ||
                  Number.isNaN(parsedCompare) ||
                  (parsedPrice !== null && !Number.isNaN(parsedPrice) && parsedCompare <= parsedPrice));
              const qtyInvalid =
                isPackageMode &&
                v.qty.trim() !== "" &&
                (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 1000);
              const dupQty =
                pricingMode === "quantity" &&
                v.qty.trim() !== "" &&
                variants.some((other, j) => j !== i && other.qty.trim() === v.qty.trim());

              const validPrice = parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice > 0;
              const perUnit =
                validPrice && isPackageMode && Number.isInteger(parsedQty) && parsedQty > 1
                  ? Math.round(parsedPrice / parsedQty)
                  : null;
              const discountPct =
                validPrice && parsedCompare !== null && Number.isFinite(parsedCompare) && parsedCompare > parsedPrice
                  ? Math.round(((parsedCompare - parsedPrice) / parsedCompare) * 100)
                  : 0;
              const vsBasePct =
                pricingMode === "quantity" && baselinePerUnit && perUnit && i > 0 && perUnit < baselinePerUnit
                  ? Math.round(((baselinePerUnit - perUnit) / baselinePerUnit) * 100)
                  : 0;

              return (
                <fieldset
                  key={v.id ?? `new-${i}`}
                  className={cn(
                    "rounded-lg border p-3.5 transition-colors sm:p-4",
                    priceInvalid || compareInvalid || qtyInvalid || dupQty
                      ? "border-destructive/60 bg-destructive/5"
                      : "bg-background/60",
                  )}
                >
                  <legend className="flex items-center gap-2 px-1 text-xs font-semibold text-foreground">
                    <span>
                      {isPackageMode
                        ? pricingMode === "quantity"
                          ? `Tier ${i + 1}`
                          : `Package ${i + 1}`
                        : `Variant ${i + 1}`}
                      {v.id ? "" : " (new)"}
                    </span>
                    {v.free && isPackageMode ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                        <Truck className="size-3" aria-hidden="true" /> Free delivery
                      </span>
                    ) : null}
                  </legend>

                  <div className="grid gap-3 sm:grid-cols-12">
                    {isPackageMode ? (
                      <>
                        <Labeled
                          label="Custom package title *"
                          hint="Customer-visible title (Bengali or English)."
                          className="sm:col-span-6"
                        >
                          <input
                            className={cn(field, "font-sans")}
                            value={v.title}
                            maxLength={80}
                            onChange={(e) => setVariant(i, { title: e.target.value })}
                            placeholder={pricingMode === "quantity" ? "২ পিস কম্বো" : "ফ্যামিলি প্যাক"}
                            required
                          />
                        </Labeled>
                        <Labeled
                          label={pricingMode === "quantity" ? "Quantity (pcs) *" : "Package quantity (pcs)"}
                          hint={dupQty ? "Duplicate quantity!" : "Whole number 1–1000."}
                          className="sm:col-span-3"
                        >
                          <input
                            className={cn(field, (qtyInvalid || dupQty) && "border-destructive")}
                            inputMode="numeric"
                            value={v.qty}
                            onChange={(e) => setVariant(i, { qty: e.target.value.replace(/\D/g, "") })}
                            placeholder="1"
                            required={pricingMode === "quantity"}
                          />
                        </Labeled>
                        <Labeled label="SKU *" className="sm:col-span-3">
                          <input
                            className={field}
                            value={v.sku}
                            onChange={(e) => setVariant(i, { sku: e.target.value.toUpperCase() })}
                            placeholder="SKU-01"
                            required
                          />
                        </Labeled>
                      </>
                    ) : (
                      <>
                        <Labeled label="SKU *" className="sm:col-span-4">
                          <input
                            className={field}
                            value={v.sku}
                            onChange={(e) => setVariant(i, { sku: e.target.value.toUpperCase() })}
                            placeholder="PROD-001"
                            required
                          />
                        </Labeled>
                        <Labeled label="Variant name" className="sm:col-span-4">
                          <input
                            className={cn(field, "font-sans")}
                            value={v.title}
                            onChange={(e) => setVariant(i, { title: e.target.value })}
                            placeholder="Default"
                          />
                        </Labeled>
                        <Labeled
                          label="Options (optional)"
                          hint="e.g. Size: M, Colour: Black"
                          className="sm:col-span-4"
                        >
                          <input
                            className={field}
                            value={v.options}
                            onChange={(e) => setVariant(i, { options: e.target.value })}
                            placeholder="Size: M"
                          />
                        </Labeled>
                      </>
                    )}

                    <Labeled
                      label={isPackageMode ? "Package price (৳) *" : "Price (৳) *"}
                      hint={priceInvalid ? "Must be > 0" : undefined}
                      className="sm:col-span-3"
                    >
                      <input
                        className={cn(field, "tabular", priceInvalid && "border-destructive")}
                        inputMode="decimal"
                        value={v.price}
                        onChange={(e) => setVariant(i, { price: e.target.value })}
                        placeholder="990"
                        required
                      />
                    </Labeled>
                    <Labeled
                      label="Compare-at price (৳)"
                      hint={compareInvalid ? "Must be higher than price" : "Strikethrough old price"}
                      className="sm:col-span-3"
                    >
                      <input
                        className={cn(field, "tabular", compareInvalid && "border-destructive")}
                        inputMode="decimal"
                        value={v.compare}
                        onChange={(e) => setVariant(i, { compare: e.target.value })}
                        placeholder="1200"
                      />
                    </Labeled>
                    <Labeled label="Cost price (৳, private)" className="sm:col-span-3">
                      <input
                        className={cn(field, "tabular")}
                        inputMode="decimal"
                        value={v.cost}
                        onChange={(e) => setVariant(i, { cost: e.target.value })}
                        placeholder="Optional"
                      />
                    </Labeled>
                    <Labeled label="Low stock alert at" className="sm:col-span-3">
                      <input
                        className={cn(field, "tabular")}
                        inputMode="numeric"
                        value={v.threshold}
                        onChange={(e) => setVariant(i, { threshold: e.target.value.replace(/\D/g, "") })}
                      />
                    </Labeled>

                    {isPackageMode ? (
                      <>
                        <Labeled
                          label="Additional package information"
                          hint="Shown under the package title on the product page."
                          className="sm:col-span-7"
                        >
                          <input
                            className={cn(field, "font-sans")}
                            value={v.note}
                            maxLength={160}
                            onChange={(e) => setVariant(i, { note: e.target.value })}
                            placeholder="যেমন: ছোট পরিবারের জন্য সেরা বা ফ্রি গিফটসহ"
                          />
                        </Labeled>
                        <Labeled label="Highlight badge" hint="Optional pill label." className="sm:col-span-5">
                          <input
                            className={cn(field, "font-sans")}
                            value={v.badge}
                            maxLength={40}
                            onChange={(e) => setVariant(i, { badge: e.target.value })}
                            placeholder="Best Seller / Popular"
                          />
                        </Labeled>
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-secondary/50 px-3 py-2 text-xs sm:col-span-12">
                          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                            <input
                              type="checkbox"
                              className="size-4 accent-primary"
                              checked={v.free}
                              onChange={(e) => setVariant(i, { free: e.target.checked })}
                            />
                            Free delivery for this package
                          </label>
                          <div className="tabular flex flex-wrap items-center gap-2 font-medium">
                            {perUnit ? <span className="text-foreground">{formatBDT(perUnit)}/পিস</span> : null}
                            {discountPct > 0 ? (
                              <span className="rounded bg-sale/10 px-1.5 py-0.5 text-sale">{discountPct}% off</span>
                            ) : null}
                            {vsBasePct > 0 ? (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-900">
                                Save {vsBasePct}% vs 1 pc
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t pt-2.5 text-xs sm:text-sm">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="radio"
                        name="default-variant"
                        checked={v.is_default}
                        onChange={() => setVariant(i, { is_default: true })}
                      />
                      Default
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={v.track}
                        onChange={(e) => setVariant(i, { track: e.target.checked })}
                      />
                      Track stock
                    </label>
                    {v.id ? (
                      <span className="text-muted-foreground">
                        In stock: {v.on_hand ?? 0}
                        {v.reserved ? `, ${v.reserved} reserved` : ""}. Change in Inventory.
                      </span>
                    ) : canSetStock ? (
                      <label className="flex items-center gap-1.5">
                        Opening stock
                        <input
                          className={cn(field, "h-8 w-20")}
                          inputMode="numeric"
                          value={v.initial}
                          onChange={(e) => setVariant(i, { initial: e.target.value.replace(/\D/g, "") })}
                        />
                      </label>
                    ) : null}

                    <div className="ml-auto flex items-center gap-1">
                      {variants.length > 1 ? (
                        <>
                          <button
                            type="button"
                            className="rounded border p-1 hover:bg-secondary disabled:opacity-30"
                            disabled={i === 0}
                            onClick={() => setVariants((vs) => move(vs, i, -1))}
                            aria-label="Move up"
                            title="Move up"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            className="rounded border p-1 hover:bg-secondary disabled:opacity-30"
                            disabled={i === variants.length - 1}
                            onClick={() => setVariants((vs) => move(vs, i, 1))}
                            aria-label="Move down"
                            title="Move down"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            className="ml-2 text-xs font-medium text-destructive hover:underline"
                            onClick={() =>
                              setVariants((vs) => {
                                const next = vs.filter((_, j) => j !== i);
                                if (v.is_default && next[0]) next[0] = { ...next[0], is_default: true };
                                return next;
                              })
                            }
                          >
                            {v.id ? "Retire" : "Remove"}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </fieldset>
              );
            })}
          </div>

          <Button type="button" variant="outline" size="sm" onClick={addVariantOrPackage}>
            <Plus />{" "}
            {isPackageMode ? (pricingMode === "quantity" ? "Add quantity tier" : "Add package") : "Add variant"}
          </Button>
        </Section>

        {/* 4. Customer-visible Bengali & English Text Customizer */}
        <Section
          title="Text content & styling (Bengali / English)"
          hint="Customize text content, font size, colour, background, bold/normal, alignment, and visibility for customer-visible elements. Leave blank to keep the clean default look."
        >
          <div className="divide-y rounded-lg border">
            {STYLE_KEYS.map((key: StyleKey) => {
              const meta = STYLE_META[key];
              const st = p.text_style[key] ?? {};
              const isOpen = Boolean(openStyleKeys[key]);
              const custom = isStyleCustomized(st);
              const upd = (patch: Partial<TextStyle>) => {
                const next: TextStyle = { ...st, ...patch };
                for (const k of Object.keys(next) as (keyof TextStyle)[]) {
                  if (next[k] === undefined || next[k] === "") delete next[k];
                }
                const nextMap = { ...p.text_style };
                if (Object.keys(next).length) nextMap[key] = next;
                else delete nextMap[key];
                set("text_style", nextMap);
              };
              const resetAll = () => {
                const nextMap = { ...p.text_style };
                delete nextMap[key];
                set("text_style", nextMap);
              };

              const previewText = st.text || (key === "name" && p.name ? p.name : meta.sample);
              const isBtn = key === "order_button" || key === "cart_button";

              return (
                <div key={key} className="bg-background/50">
                  <button
                    type="button"
                    onClick={() => setOpenStyleKeys((o) => ({ ...o, [key]: !o[key] }))}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-secondary/40"
                  >
                    <span className="flex items-center gap-2">
                      {isOpen ? (
                        <ChevronDown className="size-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="size-4 text-muted-foreground" />
                      )}
                      <span className="text-sm font-medium">{meta.title}</span>
                      {st.hidden ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
                          <EyeOff className="size-3" /> Hidden
                        </span>
                      ) : custom ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                          Customized
                        </span>
                      ) : null}
                    </span>
                    <span className="max-w-[12rem] truncate font-sans text-xs text-muted-foreground">
                      {st.text || meta.defaultText || "Default"}
                    </span>
                  </button>

                  {isOpen ? (
                    <div className="space-y-3 border-t bg-card p-3.5">
                      <p className="text-xs text-muted-foreground">{meta.description}</p>

                      {meta.allowText ? (
                        <Labeled label="Custom text content (Bengali or English)">
                          {meta.multiline ? (
                            <textarea
                              className={cn(field, "h-auto py-2 font-sans")}
                              rows={3}
                              maxLength={meta.maxTextLength}
                              value={st.text ?? ""}
                              onChange={(e) => upd({ text: e.target.value || undefined })}
                              placeholder={
                                key === "description" ? "Leave blank to use Full description above" : meta.defaultText
                              }
                            />
                          ) : (
                            <input
                              className={cn(field, "font-sans")}
                              maxLength={meta.maxTextLength}
                              value={st.text ?? ""}
                              onChange={(e) => upd({ text: e.target.value || undefined })}
                              placeholder={key === "name" ? p.name || meta.sample : meta.defaultText}
                            />
                          )}
                        </Labeled>
                      ) : null}

                      <div className="grid gap-3 sm:grid-cols-12">
                        <Labeled label={`Font size (${SIZE_MIN}–${SIZE_MAX}px)`} className="sm:col-span-3">
                          <input
                            className={field}
                            type="number"
                            min={SIZE_MIN}
                            max={SIZE_MAX}
                            value={st.size ?? ""}
                            onChange={(e) =>
                              upd({
                                size: e.target.value
                                  ? Math.min(SIZE_MAX, Math.max(SIZE_MIN, Number(e.target.value)))
                                  : undefined,
                              })
                            }
                            placeholder="Default"
                          />
                        </Labeled>
                        <Labeled label="Weight" className="sm:col-span-3">
                          <select
                            className={field}
                            value={st.bold === undefined ? "" : st.bold ? "bold" : "normal"}
                            onChange={(e) =>
                              upd({ bold: e.target.value === "" ? undefined : e.target.value === "bold" })
                            }
                          >
                            <option value="">Default</option>
                            <option value="bold">Bold</option>
                            <option value="normal">Normal</option>
                          </select>
                        </Labeled>
                        {meta.allowAlign ? (
                          <Labeled label="Alignment" className="sm:col-span-3">
                            <select
                              className={field}
                              value={st.align ?? ""}
                              onChange={(e) => upd({ align: (e.target.value || undefined) as TextStyle["align"] })}
                            >
                              <option value="">Default</option>
                              <option value="left">Left</option>
                              <option value="center">Center</option>
                              <option value="right">Right</option>
                            </select>
                          </Labeled>
                        ) : null}
                        <Labeled label="Font colour" className="sm:col-span-3">
                          <span className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={st.color ?? "#14201b"}
                              onChange={(e) => upd({ color: e.target.value })}
                              className="h-9 w-11 cursor-pointer rounded border"
                              aria-label={`${meta.title} font colour`}
                            />
                            {st.color ? (
                              <button
                                type="button"
                                className="text-xs underline"
                                onClick={() => upd({ color: undefined })}
                              >
                                Reset
                              </button>
                            ) : (
                              <span className="text-xs text-muted-foreground">Auto</span>
                            )}
                          </span>
                        </Labeled>

                        {meta.allowBg ? (
                          <Labeled
                            label="Background colour"
                            hint={key === "name" ? "Default is transparent (no white box)." : "Optional highlight."}
                            className="sm:col-span-6"
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="color"
                                value={st.bg ?? "#f5f4ef"}
                                onChange={(e) => upd({ bg: e.target.value })}
                                className="h-9 w-11 cursor-pointer rounded border"
                                aria-label={`${meta.title} background colour`}
                              />
                              {st.bg ? (
                                <button
                                  type="button"
                                  className="text-xs underline"
                                  onClick={() => upd({ bg: undefined })}
                                >
                                  Clear (transparent)
                                </button>
                              ) : (
                                <span className="text-xs text-muted-foreground">Transparent</span>
                              )}
                            </span>
                          </Labeled>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="flex cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="size-4 accent-primary"
                            checked={st.hidden === true}
                            onChange={(e) => upd({ hidden: e.target.checked ? true : undefined })}
                          />
                          Hide this element on the product page
                        </label>
                        {custom ? (
                          <button
                            type="button"
                            onClick={resetAll}
                            className="text-xs font-medium text-muted-foreground underline hover:text-foreground"
                          >
                            Reset all styling
                          </button>
                        ) : null}
                      </div>

                      {/* Live preview */}
                      <div className="rounded-md border bg-surface/70 p-3">
                        <p className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                          Live preview
                        </p>
                        {st.hidden ? (
                          <p className="text-xs text-muted-foreground italic">Hidden from customers.</p>
                        ) : isBtn ? (
                          <div className="flex">
                            <span
                              className={cn(
                                "inline-flex min-h-10 items-center justify-center rounded-lg px-5 font-sans text-sm font-bold",
                                key === "order_button"
                                  ? "bg-accent text-accent-foreground"
                                  : "border-2 border-primary text-primary",
                              )}
                              style={buttonStyleCss(st)}
                            >
                              {previewText}
                            </span>
                          </div>
                        ) : (
                          <p className="font-sans text-base leading-relaxed text-foreground" style={styleCss(st)}>
                            {previewText}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Section>

        {/* 5. Specifications */}
        <Section title="Specifications" hint="Shown as a specification table inside the details tab.">
          {specs.map((s, i) => (
            <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
              <input
                className={field}
                placeholder="Group"
                value={s.group_name}
                onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, group_name: e.target.value } : x)))}
                aria-label="Group"
              />
              <input
                className={field}
                placeholder="Label"
                value={s.label}
                onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                aria-label="Label"
              />
              <input
                className={field}
                placeholder="Value"
                value={s.value}
                onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                aria-label="Value"
              />
              <button
                type="button"
                className="justify-self-end px-2 text-destructive hover:opacity-75"
                onClick={() => setSpecs((l) => l.filter((_, j) => j !== i))}
                aria-label="Remove specification"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setSpecs((l) => [...l, { group_name: l.at(-1)?.group_name ?? "General", label: "", value: "" }])
            }
          >
            <Plus /> Add specification
          </Button>
        </Section>
      </div>

      {/* Right Sticky Sidebar */}
      <div className="space-y-5">
        <div className="sticky top-20 space-y-5">
          <Section title="Publish & status">
            <select
              aria-label="Status"
              className={field}
              value={p.status}
              onChange={(e) => set("status", e.target.value as typeof p.status)}
            >
              <option value="draft">Draft: hidden from the store</option>
              <option value="active">Active: on sale</option>
              <option value="archived">Archived: no longer sold</option>
            </select>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={p.is_featured}
                onChange={(e) => set("is_featured", e.target.checked)}
              />
              Feature on the homepage
            </label>
            {error ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 p-2.5 text-sm font-medium text-destructive"
              >
                {error}
              </p>
            ) : null}
            {saved && !error ? (
              <p
                role="status"
                className="rounded-md border border-success/40 bg-success/5 p-2.5 text-sm font-medium text-success"
              >
                Saved successfully.
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "Saving…" : product ? "Save changes" : "Create product"}
            </Button>
            {product && p.status === "active" ? (
              <a
                href={`/product/${p.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center text-sm text-primary hover:underline"
              >
                View in store
              </a>
            ) : null}
          </Section>

          <Section title="Organise">
            <Labeled label="Category *">
              <select
                className={field}
                value={p.category_id}
                onChange={(e) => set("category_id", e.target.value)}
                required
              >
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {"\u00a0\u00a0".repeat(c.depth ?? 0)}
                    {c.name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Brand">
              <select className={field} value={p.brand_id ?? ""} onChange={(e) => set("brand_id", e.target.value)}>
                <option value="">No brand</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Labeled>
          </Section>

          <Section title="Delivery & warranty">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border bg-secondary/40 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={deliveryEnabled}
                onChange={(e) => toggleDeliveryEnabled(e.target.checked)}
              />
              <span>
                <span className="font-medium">Enable delivery charges for this product</span>
                <span className="block text-xs text-muted-foreground">
                  Turn off to disable delivery charges (always FREE delivery for this product).
                </span>
              </span>
            </label>

            {!deliveryEnabled ? (
              <div className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                <Truck className="size-4 shrink-0" aria-hidden="true" />
                Delivery charges are disabled — this product ships FREE.
              </div>
            ) : (
              <div className="space-y-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={p.delivery_fee_inside.trim() === "0" && p.delivery_fee_outside.trim() === "0"}
                    onChange={(e) => {
                      if (e.target.checked) toggleDeliveryEnabled(false);
                    }}
                  />
                  Always free delivery (set charges to ৳0)
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Labeled label="Inside Dhaka (৳)" hint="Blank = store default.">
                    <input
                      className={cn(field, "tabular")}
                      inputMode="decimal"
                      value={p.delivery_fee_inside}
                      onChange={(e) => set("delivery_fee_inside", e.target.value)}
                      placeholder="Default"
                    />
                  </Labeled>
                  <Labeled label="Outside Dhaka (৳)" hint="Blank = store default.">
                    <input
                      className={cn(field, "tabular")}
                      inputMode="decimal"
                      value={p.delivery_fee_outside}
                      onChange={(e) => set("delivery_fee_outside", e.target.value)}
                      placeholder="Default"
                    />
                  </Labeled>
                </div>
                <Labeled label="Extra heavy-item charge (৳)" hint="Added once per order when needed.">
                  <input
                    className={cn(field, "tabular")}
                    inputMode="decimal"
                    value={p.extra_delivery_fee}
                    onChange={(e) => set("extra_delivery_fee", e.target.value)}
                    placeholder="0"
                  />
                </Labeled>
                <Labeled
                  label="Free delivery from qty (2–99)"
                  hint="Free delivery when customer orders at least this many. Blank = off."
                >
                  <input
                    className={cn(field, "tabular")}
                    inputMode="numeric"
                    value={p.free_delivery_min_qty}
                    onChange={(e) => set("free_delivery_min_qty", e.target.value.replace(/\D/g, ""))}
                    placeholder="Off (e.g. 3)"
                  />
                </Labeled>
                {isPackageMode ? (
                  <p className="rounded-md bg-secondary/60 px-2.5 py-2 text-xs text-muted-foreground">
                    Tip: You can also turn on <strong>Free delivery</strong> per individual package above.
                  </p>
                ) : null}
              </div>
            )}

            <Labeled
              label="Status line (optional)"
              hint="Shown on the product page as “বর্তমান অবস্থা: …”. Leave blank to hide it."
            >
              <input
                className={field}
                value={p.status_line}
                maxLength={200}
                onChange={(e) => set("status_line", e.target.value)}
                placeholder="For example: স্টকে আছে"
              />
            </Labeled>
            <Labeled
              label="Estimated delivery line (optional)"
              hint="Shown on the product page as “আনুমানিক ডেলিভারি: …”. Leave blank to hide it."
            >
              <input
                className={field}
                value={p.estimated_delivery_line}
                maxLength={200}
                onChange={(e) => set("estimated_delivery_line", e.target.value)}
                placeholder="For example: ৩–৫ দিনের মধ্যে"
              />
            </Labeled>
            <Labeled label="Warranty">
              <input
                className={field}
                value={p.warranty}
                onChange={(e) => set("warranty", e.target.value)}
                placeholder="For example: 1 year brand warranty"
              />
            </Labeled>
            <Labeled label="Internal delivery note" hint="Not shown as a checkout input field.">
              <input
                className={field}
                value={p.delivery_note}
                onChange={(e) => set("delivery_note", e.target.value)}
                placeholder="Optional note for staff"
              />
            </Labeled>
          </Section>

          <Section title="Search engines (SEO)">
            <Labeled label="Page title" hint={`${p.seo_title.length}/70`}>
              <input
                className={field}
                maxLength={70}
                value={p.seo_title}
                onChange={(e) => set("seo_title", e.target.value)}
                placeholder={p.name}
              />
            </Labeled>
            <Labeled label="Meta description" hint={`${p.seo_description.length}/170`}>
              <textarea
                className={cn(field, "h-auto py-2")}
                rows={3}
                maxLength={170}
                value={p.seo_description}
                onChange={(e) => set("seo_description", e.target.value)}
              />
            </Labeled>
          </Section>
        </div>
      </div>
    </form>
  );
}
