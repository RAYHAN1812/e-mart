"use client";
import { cleanStyles, SIZE_MAX, SIZE_MIN, STYLE_KEYS, type TextStyle, type TextStyles } from "@/lib/catalog/text-style";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from "lucide-react";
import { saveProduct, uploadProductImage, type ProductInput } from "@/app/admin/(console)/products/actions";
import { Button } from "@/components/ui/button";
import type { EditableProduct, Option } from "@/lib/admin/catalog";
import { mediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

type VariantDraft = {
  id?: string;
  sku: string;
  title: string;
  options: string;
  /** Package note and badge (kept in the variant's options as _note / _badge). */
  note: string;
  badge: string;
  /** Free delivery for this package (kept in the variant's options as _free_delivery). */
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
const toPaisa = (s: string) => (s.trim() === "" ? null : Math.round(Number(s) * 100));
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
      .filter((p) => p.length === 2 && p[0] && p[1]),
  );
const optionsStr = (o: Record<string, string>) =>
  Object.entries(o)
    .filter(([k]) => !k.startsWith("_"))
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");

const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium">{title}</h2>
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
    <label className={cn("grid gap-1 text-sm", className)}>
      <span>{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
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
    package_select: product?.package_select ?? false,
    text_style: (product?.text_style ?? {}) as TextStyles,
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

  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) => {
    setSaved(false);
    setP((s) => ({ ...s, [k]: v, ...(k === "name" && !s.slugTouched ? { slug: slugify(String(v)) } : {}) }));
  };
  const setVariant = (i: number, patch: Partial<VariantDraft>) => {
    setSaved(false);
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

  const submit = () => {
    setError(null);
    const bad = variants.findIndex((v) => toPaisa(v.price) === null || Number.isNaN(toPaisa(v.price)));
    if (bad >= 0) return setError(`Variant ${bad + 1} needs a price.`);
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
      package_select: p.package_select,
      text_style: cleanStyles(p.text_style),
      warranty: p.warranty,
      delivery_note: p.delivery_note,
      extra_delivery_fee: toPaisa(p.extra_delivery_fee) ?? 0,
      delivery_fee_inside: toPaisa(p.delivery_fee_inside),
      delivery_fee_outside: toPaisa(p.delivery_fee_outside),
      free_delivery_min_qty: p.free_delivery_min_qty.trim() ? Math.round(Number(p.free_delivery_min_qty)) : null,
      seo_title: p.seo_title,
      seo_description: p.seo_description,
      variants: variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        title: v.title || "Default",
        options: {
          ...parseOptions(v.options),
          ...(p.package_select && v.note.trim() ? { _note: v.note.trim() } : {}),
          ...(p.package_select && v.badge.trim() ? { _badge: v.badge.trim() } : {}),
          ...(p.package_select && v.free ? { _free_delivery: "1" } : {}),
        },
        price: toPaisa(v.price)!,
        compare_at_price: toPaisa(v.compare),
        cost_price: toPaisa(v.cost),
        is_default: v.is_default,
        is_active: true,
        low_stock_threshold: Number(v.threshold) || 0,
        track_inventory: v.track,
        initial_stock: !v.id && v.initial ? Number(v.initial) : undefined,
      })),
      images,
      specs: specs.filter((s) => s.label && s.value),
    };
    start(async () => {
      const res = await saveProduct(input);
      if (res.error) return setError(res.error);
      setSaved(true);
      if (!product && res.savedId) router.replace(`/admin/products/${res.savedId}`);
      else router.refresh();
    });
  };

  const upload = async (file: File) => {
    setUploading(true);
    const fd = new FormData();
    fd.set("file", file);
    const res = await uploadProductImage(fd);
    setUploading(false);
    if (res.error) setError(res.error);
    else if (res.path) setImages((im) => [...im, { storage_path: res.path!, alt: "" }]);
  };

  return (
    <form
      className="grid gap-5 lg:grid-cols-[1.7fr_1fr]"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="space-y-5">
        <Section title="Basics">
          <Labeled label="Name">
            <input
              className={field}
              value={p.name}
              onChange={(e) => set("name", e.target.value)}
              required
              maxLength={200}
            />
          </Labeled>
          <Labeled label="Web address" hint={`sadidmartbd.com/product/${p.slug || "…"}`}>
            <input
              className={field}
              value={p.slug}
              onChange={(e) => {
                set("slug", slugify(e.target.value));
                set("slugTouched", true);
              }}
              required
            />
          </Labeled>
          <Labeled label="Short description" hint="Shown under the title and in search results. Up to 500 characters.">
            <textarea
              className={cn(field, "h-auto py-2")}
              rows={2}
              maxLength={500}
              value={p.short_description}
              onChange={(e) => set("short_description", e.target.value)}
            />
          </Labeled>
          <Labeled
            label="Full description (পণ্যের বিস্তারিত)"
            hint="Shown in the পণ্যের বিস্তারিত tab. Write one point per line. Each line gets a green ✅ automatically."
          >
            <textarea
              className={cn(field, "h-auto py-2")}
              rows={8}
              value={p.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder={"প্রতিটি প্যাকেটে থাকছে ৪৮ পিস।\nকাপড় ও আলমারিতে বাজে গন্ধ দূর করে।"}
            />
          </Labeled>
        </Section>

        <Section title="Images" hint="The first image is the main one. JPG, PNG, WebP or AVIF, up to 5 MB.">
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
                      <span className="absolute top-1.5 left-1.5 rounded bg-card px-1.5 text-xs">Main</span>
                    ) : null}
                  </div>
                  <input
                    className={cn(field, "h-8 text-xs")}
                    placeholder="Describe the image"
                    value={im.alt}
                    onChange={(e) => setImages((l) => l.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                    aria-label={`Alt text for image ${i + 1}`}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="rounded border p-1 disabled:opacity-30"
                      disabled={i === 0}
                      onClick={() => setImages((l) => move(l, i, -1))}
                      aria-label="Move earlier"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className="rounded border p-1 disabled:opacity-30"
                      disabled={i === images.length - 1}
                      onClick={() => setImages((l) => move(l, i, 1))}
                      aria-label="Move later"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className="ml-auto rounded border p-1 text-destructive"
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

        <Section
          title="Variants and prices"
          hint="Prices in taka. Options look like “Size: M, Colour: Black”. Leave options empty for a product with one variant."
        >
          <div className="space-y-3">
            {variants.map((v, i) => (
              <fieldset key={v.id ?? `new-${i}`} className="rounded-md border p-3">
                <legend className="px-1 text-xs text-muted-foreground">
                  Type {i + 1}
                  {v.id ? "" : " (new)"}
                </legend>
                <div className="grid gap-2 sm:grid-cols-12">
                  <Labeled label="SKU" className="sm:col-span-4">
                    <input
                      className={field}
                      value={v.sku}
                      onChange={(e) => setVariant(i, { sku: e.target.value.toUpperCase() })}
                      required
                    />
                  </Labeled>
                  <Labeled label="Name" className="sm:col-span-3">
                    <input
                      className={field}
                      value={v.title}
                      onChange={(e) => setVariant(i, { title: e.target.value })}
                    />
                  </Labeled>
                  <Labeled label="Options" className="sm:col-span-5">
                    <input
                      className={field}
                      value={v.options}
                      onChange={(e) => setVariant(i, { options: e.target.value })}
                      placeholder="Size: M"
                    />
                  </Labeled>
                  {p.package_select ? (
                    <>
                      <Labeled label="Package note (shown under the name)" className="sm:col-span-6">
                        <input
                          className={field}
                          value={v.note}
                          maxLength={120}
                          onChange={(e) => setVariant(i, { note: e.target.value })}
                          placeholder="Best for a small family"
                        />
                      </Labeled>
                      <Labeled label="Badge (highlight)" className="sm:col-span-4">
                        <input
                          className={field}
                          value={v.badge}
                          maxLength={40}
                          onChange={(e) => setVariant(i, { badge: e.target.value })}
                          placeholder="Best Family Choice"
                        />
                      </Labeled>
                      <label className="flex items-center gap-2 text-sm sm:col-span-12">
                        <input
                          type="checkbox"
                          checked={v.free}
                          onChange={(e) => setVariant(i, { free: e.target.checked })}
                        />
                        Free delivery for this package
                      </label>
                    </>
                  ) : null}
                  <Labeled label="Price (৳)" className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="decimal"
                      value={v.price}
                      onChange={(e) => setVariant(i, { price: e.target.value })}
                      required
                    />
                  </Labeled>
                  <Labeled label="Compare-at price (৳)" className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="decimal"
                      value={v.compare}
                      onChange={(e) => setVariant(i, { compare: e.target.value })}
                    />
                  </Labeled>
                  <Labeled label="Cost price (৳, private)" className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="decimal"
                      value={v.cost}
                      onChange={(e) => setVariant(i, { cost: e.target.value })}
                    />
                  </Labeled>
                  <Labeled label="Low stock at" className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="numeric"
                      value={v.threshold}
                      onChange={(e) => setVariant(i, { threshold: e.target.value.replace(/\D/g, "") })}
                    />
                  </Labeled>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="default-variant"
                      checked={v.is_default}
                      onChange={() => setVariant(i, { is_default: true })}
                    />{" "}
                    Default
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={v.track}
                      onChange={(e) => setVariant(i, { track: e.target.checked })}
                    />{" "}
                    Track stock
                  </label>
                  {v.id ? (
                    <span className="text-muted-foreground">
                      In stock: {v.on_hand ?? 0}
                      {v.reserved ? `, ${v.reserved} reserved` : ""}. Change it in Inventory.
                    </span>
                  ) : canSetStock ? (
                    <label className="flex items-center gap-2">
                      Opening stock{" "}
                      <input
                        className={cn(field, "w-20")}
                        inputMode="numeric"
                        value={v.initial}
                        onChange={(e) => setVariant(i, { initial: e.target.value.replace(/\D/g, "") })}
                      />
                    </label>
                  ) : null}
                  {variants.length > 1 ? (
                    <button
                      type="button"
                      className="ml-auto text-destructive hover:underline"
                      onClick={() =>
                        setVariants((vs) => {
                          const next = vs.filter((_, j) => j !== i);
                          if (v.is_default && next[0]) next[0] = { ...next[0], is_default: true };
                          return next;
                        })
                      }
                    >
                      {v.id ? "Retire variant" : "Remove"}
                    </button>
                  ) : null}
                </div>
              </fieldset>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setVariants((vs) => {
                // A new variant starts as a copy of the first one, so only what differs needs changing.
                const first = vs[0];
                const taken = new Set(vs.map((v) => v.sku.toLowerCase()));
                let sku = "";
                if (first?.sku) {
                  let n = vs.length + 1;
                  while (taken.has(`${first.sku}-${n}`.toLowerCase())) n++;
                  sku = `${first.sku}-${n}`;
                }
                return [
                  ...vs,
                  {
                    sku,
                    title: first?.title && first.title !== "Default" ? first.title : "",
                    options: first?.options ?? "",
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
              })
            }
          >
            <Plus /> Add variant
          </Button>
        </Section>

        <Section title="Specifications" hint="Shown as a table on the product page and in compare.">
          {specs.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_2fr_auto] gap-2">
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
                className="px-2 text-destructive"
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

      <div className="space-y-5">
        <div className="sticky top-20 space-y-5">
          <Section title="Status">
            <select
              className={field}
              value={p.status}
              onChange={(e) => set("status", e.target.value as typeof p.status)}
            >
              <option value="draft">Draft: hidden from the store</option>
              <option value="active">Active: on sale</option>
              <option value="archived">Archived: no longer sold</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={p.is_featured} onChange={(e) => set("is_featured", e.target.checked)} />{" "}
              Feature on the homepage
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={p.package_select}
                onChange={(e) => set("package_select", e.target.checked)}
              />
              <span>
                Package selection (প্যাকেজ নির্বাচন করুন *)
                <span className="block text-xs text-muted-foreground">
                  When on, each active variant below is shown as a package: the variant title is the package name, and
                  its price, compare-at price, active switch and position apply to that package. Customers must pick
                  one.
                </span>
              </span>
            </label>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {saved && !error ? (
              <p role="status" className="text-sm text-success">
                Saved.
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "Saving…" : product ? "Save changes" : "Create product"}
            </Button>
            {product && p.status === "active" ? (
              <a
                href={`/product/${p.slug}`}
                target="_blank"
                className="block text-center text-sm text-primary hover:underline"
              >
                View in store
              </a>
            ) : null}
          </Section>
          <Section title="Organise">
            <Labeled label="Category">
              <select
                className={field}
                value={p.category_id}
                onChange={(e) => set("category_id", e.target.value)}
                required
              >
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {"  ".repeat(c.depth ?? 0)}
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
          <Section title="Text display (optional)">
            <p className="text-xs text-muted-foreground">
              Change how the product name and description look on the product page. Leave blank to keep the normal look.
            </p>
            {STYLE_KEYS.map((key) => {
              const st = p.text_style[key] ?? {};
              const upd = (patch: Partial<TextStyle>) => {
                const next = { ...st, ...patch };
                for (const k of Object.keys(next) as (keyof TextStyle)[]) if (next[k] === undefined) delete next[k];
                set("text_style", { ...p.text_style, [key]: next });
              };
              return (
                <div key={key} className="grid gap-2 rounded-md border p-3 sm:grid-cols-12">
                  <p className="text-sm font-medium capitalize sm:col-span-12">{key}</p>
                  <Labeled label={`Size (${SIZE_MIN}-${SIZE_MAX}px)`} className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="numeric"
                      value={st.size ?? ""}
                      onChange={(e) => upd({ size: e.target.value ? Number(e.target.value) : undefined })}
                    />
                  </Labeled>
                  <Labeled label="Colour" className="sm:col-span-3">
                    <span className="flex items-center gap-2">
                      <input
                        type="color"
                        value={st.color ?? "#1a1a1a"}
                        onChange={(e) => upd({ color: e.target.value })}
                        className="h-9 w-12 rounded border"
                      />
                      <button type="button" className="text-xs underline" onClick={() => upd({ color: undefined })}>
                        Reset
                      </button>
                    </span>
                  </Labeled>
                  <Labeled label="Alignment" className="sm:col-span-3">
                    <select
                      className={field}
                      value={st.align ?? ""}
                      onChange={(e) => upd({ align: (e.target.value || undefined) as TextStyle["align"] })}
                    >
                      <option value="">Normal</option>
                      <option value="left">Left</option>
                      <option value="center">Centre</option>
                      <option value="right">Right</option>
                    </select>
                  </Labeled>
                  <Labeled label="Weight" className="sm:col-span-3">
                    <select
                      className={field}
                      value={st.bold === undefined ? "" : st.bold ? "bold" : "normal"}
                      onChange={(e) => upd({ bold: e.target.value === "" ? undefined : e.target.value === "bold" })}
                    >
                      <option value="">Normal look</option>
                      <option value="bold">Bold</option>
                      <option value="normal">Not bold</option>
                    </select>
                  </Labeled>
                  <label className="flex items-center gap-2 text-sm sm:col-span-12">
                    <input
                      type="checkbox"
                      checked={st.hidden === true}
                      onChange={(e) => upd({ hidden: e.target.checked ? true : undefined })}
                    />
                    Hide this text on the product page
                  </label>
                </div>
              );
            })}
          </Section>
          <Section title="Delivery and warranty">
            <Labeled label="Warranty">
              <input
                className={field}
                value={p.warranty}
                onChange={(e) => set("warranty", e.target.value)}
                placeholder="For example: 1 year brand warranty"
              />
            </Labeled>
            <Labeled label="Delivery note">
              <input className={field} value={p.delivery_note} onChange={(e) => set("delivery_note", e.target.value)} />
            </Labeled>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.delivery_fee_inside.trim() === "0" && p.delivery_fee_outside.trim() === "0"}
                onChange={(e) => {
                  // Free delivery for this product: both charges 0. Unticking goes back to the normal charge.
                  set("delivery_fee_inside", e.target.checked ? "0" : "");
                  set("delivery_fee_outside", e.target.checked ? "0" : "");
                }}
              />
              Always free delivery for this product
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Labeled label="Delivery charge inside Dhaka (৳)" hint="Blank uses the normal charge.">
                <input
                  className={field}
                  inputMode="decimal"
                  value={p.delivery_fee_inside}
                  onChange={(e) => set("delivery_fee_inside", e.target.value)}
                  placeholder="Normal charge"
                />
              </Labeled>
              <Labeled label="Delivery charge outside Dhaka (৳)" hint="Blank uses the normal charge.">
                <input
                  className={field}
                  inputMode="decimal"
                  value={p.delivery_fee_outside}
                  onChange={(e) => set("delivery_fee_outside", e.target.value)}
                  placeholder="Normal charge"
                />
              </Labeled>
            </div>
            <Labeled
              label="Free delivery offer"
              hint="Delivery is free when a customer orders at least this many of this product. Blank means no offer."
            >
              <select
                className={field}
                value={p.free_delivery_min_qty}
                onChange={(e) => set("free_delivery_min_qty", e.target.value)}
              >
                <option value="">No offer</option>
                {[2, 3, 4, 5, 6, 10].map((n) => (
                  <option key={n} value={String(n)}>
                    Free delivery when ordering {n} or more
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Extra delivery charge (৳)" hint="For large or heavy items. Added once per order.">
              <input
                className={field}
                inputMode="decimal"
                value={p.extra_delivery_fee}
                onChange={(e) => set("extra_delivery_fee", e.target.value)}
              />
            </Labeled>
          </Section>
          <Section title="Search engines">
            <Labeled label="Page title" hint={`${p.seo_title.length}/70`}>
              <input
                className={field}
                maxLength={70}
                value={p.seo_title}
                onChange={(e) => set("seo_title", e.target.value)}
                placeholder={p.name}
              />
            </Labeled>
            <Labeled label="Description" hint={`${p.seo_description.length}/170`}>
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
