"use client";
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
    warranty: product?.warranty ?? "",
    delivery_note: product?.delivery_note ?? "",
    extra_delivery_fee: takaStr(product?.extra_delivery_fee ?? 0),
    seo_title: product?.seo_title ?? "",
    seo_description: product?.seo_description ?? "",
  }));
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    (product?.variants.length ? product.variants : [null]).map((v) => ({
      id: v?.id,
      sku: v?.sku ?? "",
      title: v?.title ?? "Default",
      options: v ? optionsStr(v.options) : "",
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
    if (bad >= 0) return setError(`ধরন ${bad + 1}-এর দাম দিন।`);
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
      warranty: p.warranty,
      delivery_note: p.delivery_note,
      extra_delivery_fee: toPaisa(p.extra_delivery_fee) ?? 0,
      seo_title: p.seo_title,
      seo_description: p.seo_description,
      variants: variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        title: v.title || "Default",
        options: parseOptions(v.options),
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
        <Section title="মূল তথ্য">
          <Labeled label="নাম">
            <input
              className={field}
              value={p.name}
              onChange={(e) => set("name", e.target.value)}
              required
              maxLength={200}
            />
          </Labeled>
          <Labeled label="ওয়েব ঠিকানা" hint={`sadidmartbd.com/products/${p.slug || "…"}`}>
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
          <Labeled label="সংক্ষিপ্ত বিবরণ" hint="শিরোনামের নিচে ও সার্চ ফলাফলে দেখাবে। সর্বোচ্চ ৫০০ অক্ষর।">
            <textarea
              className={cn(field, "h-auto py-2")}
              rows={2}
              maxLength={500}
              value={p.short_description}
              onChange={(e) => set("short_description", e.target.value)}
            />
          </Labeled>
          <Labeled label="পূর্ণ বিবরণ">
            <textarea
              className={cn(field, "h-auto py-2")}
              rows={8}
              value={p.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </Labeled>
        </Section>

        <Section title="ছবি" hint="প্রথম ছবিটি প্রধান ছবি। JPG, PNG, WebP বা AVIF, সর্বোচ্চ ৫ MB।">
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
                      <span className="absolute top-1.5 left-1.5 rounded bg-card px-1.5 text-xs">প্রধান</span>
                    ) : null}
                  </div>
                  <input
                    className={cn(field, "h-8 text-xs")}
                    placeholder="ছবির বিবরণ লিখুন"
                    value={im.alt}
                    onChange={(e) => setImages((l) => l.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                    aria-label={`ছবি ${i + 1}-এর বিবরণ`}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="rounded border p-1 disabled:opacity-30"
                      disabled={i === 0}
                      onClick={() => setImages((l) => move(l, i, -1))}
                      aria-label="আগে নিন"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className="rounded border p-1 disabled:opacity-30"
                      disabled={i === images.length - 1}
                      onClick={() => setImages((l) => move(l, i, 1))}
                      aria-label="পরে নিন"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className="ml-auto rounded border p-1 text-destructive"
                      onClick={() => setImages((l) => l.filter((_, j) => j !== i))}
                      aria-label="ছবি সরান"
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
              <ImagePlus className="size-4" aria-hidden="true" /> {uploading ? "আপলোড হচ্ছে…" : "ছবি আপলোড করুন"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="sr-only"
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
            </label>
            <span className="text-xs text-muted-foreground">অথবা</span>
            <input
              className={cn(field, "w-64")}
              placeholder="ছবির পাথ বা URL পেস্ট করুন"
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
              যোগ করুন
            </Button>
          </div>
        </Section>

        <Section
          title="ধরন ও দাম"
          hint="দাম টাকায়। অপশন লিখুন এভাবে: “Size: M, Colour: Black”। একটিমাত্র ধরনের পণ্যে অপশন খালি রাখুন।"
        >
          <div className="space-y-3">
            {variants.map((v, i) => (
              <fieldset key={v.id ?? `new-${i}`} className="rounded-md border p-3">
                <legend className="px-1 text-xs text-muted-foreground">
                  ধরন {i + 1}
                  {v.id ? "" : " (নতুন)"}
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
                  <Labeled label="নাম" className="sm:col-span-3">
                    <input
                      className={field}
                      value={v.title}
                      onChange={(e) => setVariant(i, { title: e.target.value })}
                    />
                  </Labeled>
                  <Labeled label="অপশন" className="sm:col-span-5">
                    <input
                      className={field}
                      value={v.options}
                      onChange={(e) => setVariant(i, { options: e.target.value })}
                      placeholder="সাইজ: M"
                    />
                  </Labeled>
                  <Labeled label="দাম (৳)" className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="decimal"
                      value={v.price}
                      onChange={(e) => setVariant(i, { price: e.target.value })}
                      required
                    />
                  </Labeled>
                  <Labeled label="আগের দাম (৳)" className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="decimal"
                      value={v.compare}
                      onChange={(e) => setVariant(i, { compare: e.target.value })}
                    />
                  </Labeled>
                  <Labeled label="ক্রয়মূল্য (৳, গোপন)" className="sm:col-span-3">
                    <input
                      className={field}
                      inputMode="decimal"
                      value={v.cost}
                      onChange={(e) => setVariant(i, { cost: e.target.value })}
                    />
                  </Labeled>
                  <Labeled label="স্টক কম ধরা হবে" className="sm:col-span-3">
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
                    ডিফল্ট
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={v.track}
                      onChange={(e) => setVariant(i, { track: e.target.checked })}
                    />{" "}
                    স্টক হিসাব রাখুন
                  </label>
                  {v.id ? (
                    <span className="text-muted-foreground">
                      স্টকে আছে: {v.on_hand ?? 0}
                      {v.reserved ? `, ${v.reserved} সংরক্ষিত` : ""}। বদলাতে স্টক পাতায় যান।
                    </span>
                  ) : canSetStock ? (
                    <label className="flex items-center gap-2">
                      শুরুর স্টক{" "}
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
                      {v.id ? "ধরনটি বন্ধ করুন" : "সরান"}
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
              setVariants((vs) => [
                ...vs,
                {
                  sku: "",
                  title: "",
                  options: "",
                  price: vs[0]?.price ?? "",
                  compare: "",
                  cost: vs[0]?.cost ?? "",
                  is_default: false,
                  threshold: "5",
                  track: true,
                  initial: "",
                },
              ])
            }
          >
            <Plus /> ধরন যোগ করুন
          </Button>
        </Section>

        <Section title="স্পেসিফিকেশন" hint="পণ্যের পাতায় ও তুলনায় টেবিল আকারে দেখাবে।">
          {specs.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_2fr_auto] gap-2">
              <input
                className={field}
                placeholder="দল"
                value={s.group_name}
                onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, group_name: e.target.value } : x)))}
                aria-label="দল"
              />
              <input
                className={field}
                placeholder="লেবেল"
                value={s.label}
                onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                aria-label="লেবেল"
              />
              <input
                className={field}
                placeholder="মান"
                value={s.value}
                onChange={(e) => setSpecs((l) => l.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                aria-label="মান"
              />
              <button
                type="button"
                className="px-2 text-destructive"
                onClick={() => setSpecs((l) => l.filter((_, j) => j !== i))}
                aria-label="স্পেসিফিকেশন সরান"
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
              setSpecs((l) => [...l, { group_name: l.at(-1)?.group_name ?? "সাধারণ", label: "", value: "" }])
            }
          >
            <Plus /> স্পেসিফিকেশন যোগ করুন
          </Button>
        </Section>
      </div>

      <div className="space-y-5">
        <div className="sticky top-20 space-y-5">
          <Section title="অবস্থা">
            <select
              className={field}
              value={p.status}
              onChange={(e) => set("status", e.target.value as typeof p.status)}
            >
              <option value="draft">খসড়া: দোকানে দেখাবে না</option>
              <option value="active">চালু: বিক্রি হচ্ছে</option>
              <option value="archived">আর্কাইভ: আর বিক্রি হয় না</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={p.is_featured} onChange={(e) => set("is_featured", e.target.checked)} />{" "}
              হোমপেজে দেখান
            </label>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {saved && !error ? (
              <p role="status" className="text-sm text-success">
                সংরক্ষণ হয়েছে।
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "সংরক্ষণ হচ্ছে…" : product ? "পরিবর্তন সংরক্ষণ" : "পণ্য তৈরি করুন"}
            </Button>
            {product && p.status === "active" ? (
              <a
                href={`/products/${p.slug}`}
                target="_blank"
                className="block text-center text-sm text-primary hover:underline"
              >
                দোকানে দেখুন
              </a>
            ) : null}
          </Section>
          <Section title="সাজানো">
            <Labeled label="ক্যাটাগরি">
              <select
                className={field}
                value={p.category_id}
                onChange={(e) => set("category_id", e.target.value)}
                required
              >
                <option value="">বাছাই করুন…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {"  ".repeat(c.depth ?? 0)}
                    {c.name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="ব্র্যান্ড">
              <select className={field} value={p.brand_id ?? ""} onChange={(e) => set("brand_id", e.target.value)}>
                <option value="">ব্র্যান্ড নেই</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Labeled>
          </Section>
          <Section title="ডেলিভারি ও ওয়ারেন্টি">
            <Labeled label="ওয়ারেন্টি">
              <input
                className={field}
                value={p.warranty}
                onChange={(e) => set("warranty", e.target.value)}
                placeholder="যেমন: ১ বছরের ব্র্যান্ড ওয়ারেন্টি"
              />
            </Labeled>
            <Labeled label="ডেলিভারি নোট">
              <input className={field} value={p.delivery_note} onChange={(e) => set("delivery_note", e.target.value)} />
            </Labeled>
            <Labeled label="অতিরিক্ত ডেলিভারি চার্জ (৳)" hint="বড় বা ভারী পণ্যের জন্য। প্রতি অর্ডারে একবার যোগ হয়।">
              <input
                className={field}
                inputMode="decimal"
                value={p.extra_delivery_fee}
                onChange={(e) => set("extra_delivery_fee", e.target.value)}
              />
            </Labeled>
          </Section>
          <Section title="সার্চ ইঞ্জিন">
            <Labeled label="পাতার শিরোনাম" hint={`${p.seo_title.length}/70`}>
              <input
                className={field}
                maxLength={70}
                value={p.seo_title}
                onChange={(e) => set("seo_title", e.target.value)}
                placeholder={p.name}
              />
            </Labeled>
            <Labeled label="বিবরণ" hint={`${p.seo_description.length}/170`}>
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
