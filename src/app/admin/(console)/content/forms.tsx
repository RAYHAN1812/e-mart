"use client";
import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addSection, deleteSection, saveBanner, savePage, saveSections, type ContentState } from "./actions";

const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const local = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 6 * 3600_000).toISOString().slice(0, 16) : "";
function Msg({ s }: { s: ContentState }) {
  return s.error ? (
    <span role="alert" className="text-sm text-destructive">
      {s.error}
    </span>
  ) : s.ok ? (
    <span role="status" className="text-sm text-success">
      {s.ok}
    </span>
  ) : null;
}

export type BannerRow = {
  id: string;
  placement: "hero" | "promo_strip" | "category" | "popup";
  title: string;
  subtitle: string | null;
  image_path: string;
  link_url: string | null;
  cta_label: string | null;
  position: number;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
};

export function BannerForm({ banner }: { banner?: BannerRow }) {
  const [s, action, pending] = useActionState(saveBanner, {});
  const [placement, setPlacement] = useState(banner?.placement ?? "hero");
  return (
    <form action={action} className="grid gap-3 text-sm sm:grid-cols-4">
      <input type="hidden" name="id" value={banner?.id ?? ""} />
      <label className="grid gap-1">
        কোথায়
        <select
          name="placement"
          value={placement}
          onChange={(e) => setPlacement(e.target.value as typeof placement)}
          className={field}
        >
          <option value="hero">হোমপেজ স্লাইডার</option>
          <option value="promo_strip">ঘোষণা বার</option>
          <option value="category">ক্যাটাগরি পাতা</option>
          <option value="popup">পপআপ</option>
        </select>
      </label>
      <label className="grid gap-1 sm:col-span-3">
        {placement === "promo_strip" ? "ঘোষণার লেখা" : "শিরোনাম"}
        <input name="title" defaultValue={banner?.title} className={field} required maxLength={120} />
      </label>
      {placement !== "promo_strip" ? (
        <>
          <label className="grid gap-1 sm:col-span-2">
            উপশিরোনাম
            <input name="subtitle" defaultValue={banner?.subtitle ?? ""} className={field} maxLength={200} />
          </label>
          <label className="grid gap-1 sm:col-span-2">
            ছবির পাথ বা URL
            <input
              name="image_path"
              defaultValue={banner?.image_path}
              className={field}
              placeholder="/samples/hero-1.jpg বা স্টোরেজ পাথ"
            />
          </label>
          <label className="grid gap-1">
            বাটনের লেখা
            <input name="cta_label" defaultValue={banner?.cta_label ?? ""} className={field} maxLength={40} />
          </label>
        </>
      ) : (
        <input type="hidden" name="image_path" value="" />
      )}
      <label className="grid gap-1">
        লিংক
        <input name="link_url" defaultValue={banner?.link_url ?? ""} className={field} placeholder="/c/electronics" />
      </label>
      <label className="grid gap-1">
        অর্ডার
        <input name="position" type="number" min={0} defaultValue={banner?.position ?? 0} className={field} />
      </label>
      <label className="grid gap-1">
        শুরু
        <input
          name="starts_at"
          type="datetime-local"
          defaultValue={local(banner?.starts_at ?? null)}
          className={field}
        />
      </label>
      <label className="grid gap-1">
        শেষ
        <input name="ends_at" type="datetime-local" defaultValue={local(banner?.ends_at ?? null)} className={field} />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_active" defaultChecked={banner?.is_active ?? true} /> দেখান
      </label>
      <div className="flex items-center gap-3 sm:col-span-4">
        <Button type="submit" size="sm" disabled={pending}>
          {banner ? "ব্যানার সংরক্ষণ" : "ব্যানার যোগ করুন"}
        </Button>
        <Msg s={s} />
      </div>
    </form>
  );
}

const sectionLabel: Record<string, string> = {
  hero: "হিরো স্লাইডার",
  categories: "ক্যাটাগরি অনুযায়ী কিনুন",
  flash_sale: "ফ্ল্যাশ সেল",
  featured: "বাছাই করা পণ্য",
  best_sellers: "বেস্ট সেলার",
  new_arrivals: "নতুন এসেছে",
  trending: "এখন জনপ্রিয়",
  promo: "প্রচার",
  recommended: "আপনার জন্য বাছাই",
  testimonials: "গ্রাহকের অভিজ্ঞতা",
  trust: "ডেলিভারি ও পেমেন্টের নিশ্চয়তা",
  newsletter: "নিউজলেটার সাইন আপ",
  product_list: "পণ্যের তালিকা",
};

export function SectionsForm({
  sections,
}: {
  sections: { id: string; kind: string; title: string | null; is_active: boolean }[];
}) {
  const [list, setList] = useState(sections);
  const [s, action, pending] = useActionState(saveSections, {});
  const move = (i: number, d: number) =>
    setList((l) => {
      const n = [...l];
      const [x] = n.splice(i, 1);
      n.splice(i + d, 0, x);
      return n;
    });
  return (
    <form action={action} className="space-y-2 text-sm">
      <ol className="divide-y rounded-md border">
        {list.map((sec, i) => (
          <li key={sec.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
            <input type="hidden" name="id" value={sec.id} />
            <span className="w-full sm:w-48">{sectionLabel[sec.kind] ?? sec.kind}</span>
            <input
              name={`title-${sec.id}`}
              defaultValue={sec.title ?? ""}
              placeholder="ডিফল্ট শিরোনাম"
              aria-label={`${sectionLabel[sec.kind] ?? sec.kind}-এর শিরোনাম`}
              className="h-8 min-w-0 flex-1 basis-40 rounded-md border border-input bg-background px-2"
            />
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name={`active-${sec.id}`} defaultChecked={sec.is_active} /> দেখান
            </label>
            <button
              type="submit"
              formAction={deleteSection.bind(null, sec.id)}
              className="rounded border p-2 text-destructive sm:p-1"
              aria-label={`${sec.title || sectionLabel[sec.kind] || sec.kind} অংশটি মুছুন`}
              onClick={(e) => {
                if (!window.confirm("এই অংশটি হোমপেজ থেকে মুছে ফেলবেন?")) e.preventDefault();
              }}
            >
              <Trash2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => move(i, -1)}
              disabled={i === 0}
              className="rounded border p-2 disabled:opacity-30 sm:p-1"
              aria-label="ওপরে নিন"
            >
              <ArrowUp className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => move(i, 1)}
              disabled={i === list.length - 1}
              className="rounded border p-2 disabled:opacity-30 sm:p-1"
              aria-label="নিচে নিন"
            >
              <ArrowDown className="size-3.5" />
            </button>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          হোমপেজ সংরক্ষণ
        </Button>
        <Msg s={s} />
      </div>
    </form>
  );
}

export function AddSectionForm({ categories }: { categories: { slug: string; name: string }[] }) {
  const [s, action, pending] = useActionState(addSection, {});
  const [kind, setKind] = useState("product_list");
  return (
    <form action={action} className="grid gap-2 text-sm sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-end">
      <label className="grid gap-1 text-xs text-muted-foreground">
        অংশের ধরন
        <select
          name="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
        >
          {Object.entries(sectionLabel).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        শিরোনাম{kind === "product_list" ? "" : " (ঐচ্ছিক)"}
        <input
          name="title"
          required={kind === "product_list"}
          placeholder={kind === "product_list" ? "যেমন: শীতের পোশাক" : "ডিফল্ট শিরোনাম"}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
        />
      </label>
      {kind === "product_list" ? (
        <>
          <label className="grid gap-1 text-xs text-muted-foreground">
            ক্যাটাগরি
            <select
              name="category_slug"
              defaultValue=""
              className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="">সব ক্যাটাগরি</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            সাজানো
            <select
              name="sort"
              defaultValue="newest"
              className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="newest">নতুন আগে</option>
              <option value="best">বেশি বিক্রিত</option>
              <option value="discount">সবচেয়ে বেশি ছাড়</option>
              <option value="price_asc">দাম: কম থেকে বেশি</option>
              <option value="price_desc">দাম: বেশি থেকে কম</option>
              <option value="rating">সেরা রেটিং</option>
            </select>
          </label>
        </>
      ) : (
        <span className="sm:col-span-2" />
      )}
      <Button type="submit" size="sm" disabled={pending}>
        অংশ যোগ করুন
      </Button>
      <div className="sm:col-span-5">
        <Msg s={s} />
      </div>
    </form>
  );
}

export function PageForm({
  page,
}: {
  page: {
    slug: string;
    title: string;
    body: string;
    seo_title: string | null;
    seo_description: string | null;
    is_published: boolean;
  };
}) {
  const [s, action, pending] = useActionState(savePage, {});
  return (
    <form action={action} className="grid gap-4 text-sm">
      <input type="hidden" name="slug" value={page.slug} />
      <label className="grid gap-1">
        শিরোনাম
        <input name="title" defaultValue={page.title} className={field} required />
      </label>
      <label className="grid gap-1">
        লেখা
        <textarea
          name="body"
          defaultValue={page.body}
          rows={18}
          className="rounded-md border border-input bg-background px-3 py-2 font-[inherit] leading-relaxed"
        />
        <span className="text-xs text-muted-foreground">
          প্রতিটি অংশের মাঝে একটি খালি লাইন রাখুন। শিরোনামের জন্য লাইনের শুরুতে “## ”, তালিকার জন্য “- ” লিখুন, অথবা প্রশ্নোত্তরের
          জন্য “Q:” ও “A:” লিখুন। খালি রাখলে শুরুর টেমপ্লেট দেখাবে।
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          সার্চের শিরোনাম
          <input name="seo_title" maxLength={70} defaultValue={page.seo_title ?? ""} className={field} />
        </label>
        <label className="grid gap-1">
          সার্চের বিবরণ
          <input name="seo_description" maxLength={170} defaultValue={page.seo_description ?? ""} className={field} />
        </label>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_published" defaultChecked={page.is_published} /> প্রকাশিত
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          পাতা সংরক্ষণ
        </Button>
        <a href={`/${page.slug}`} target="_blank" className="text-primary hover:underline">
          পাতা দেখুন
        </a>
        <Msg s={s} />
      </div>
    </form>
  );
}
