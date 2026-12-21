"use client";
import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media";
import {
  addSection,
  deleteSection,
  saveBanner,
  savePage,
  saveSections,
  saveTestimonial,
  uploadSiteImage,
  type ContentState,
} from "./actions";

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
        Where
        <select
          name="placement"
          value={placement}
          onChange={(e) => setPlacement(e.target.value as typeof placement)}
          className={field}
        >
          <option value="hero">Homepage slider</option>
          <option value="promo_strip">Announcement bar</option>
          <option value="category">Category page</option>
          <option value="popup">Popup</option>
        </select>
      </label>
      <label className="grid gap-1 sm:col-span-3">
        {placement === "promo_strip" ? "Announcement text" : "Headline"}
        <input name="title" defaultValue={banner?.title} className={field} required maxLength={120} />
      </label>
      {placement !== "promo_strip" ? (
        <>
          <label className="grid gap-1 sm:col-span-2">
            Subtitle
            <input name="subtitle" defaultValue={banner?.subtitle ?? ""} className={field} maxLength={200} />
          </label>
          <BannerImage initial={banner?.image_path ?? ""} />
          <label className="grid gap-1">
            Button text
            <input name="cta_label" defaultValue={banner?.cta_label ?? ""} className={field} maxLength={40} />
          </label>
        </>
      ) : (
        <input type="hidden" name="image_path" value="" />
      )}
      <label className="grid gap-1">
        Link
        <input name="link_url" defaultValue={banner?.link_url ?? ""} className={field} placeholder="/c/electronics" />
      </label>
      <label className="grid gap-1">
        Position
        <input name="position" type="number" min={0} defaultValue={banner?.position ?? 0} className={field} />
      </label>
      <label className="grid gap-1">
        Starts
        <input
          name="starts_at"
          type="datetime-local"
          defaultValue={local(banner?.starts_at ?? null)}
          className={field}
        />
      </label>
      <label className="grid gap-1">
        Ends
        <input name="ends_at" type="datetime-local" defaultValue={local(banner?.ends_at ?? null)} className={field} />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_active" defaultChecked={banner?.is_active ?? true} /> Show
      </label>
      <div className="flex items-center gap-3 sm:col-span-4">
        <Button type="submit" size="sm" disabled={pending}>
          {banner ? "Save banner" : "Add a banner"}
        </Button>
        <Msg s={s} />
      </div>
    </form>
  );
}

/** Banner picture: upload a photo, or paste a path or link. The preview shows what customers will see. */
function BannerImage({ initial }: { initial: string }) {
  const [path, setPath] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = mediaUrl(path, "site-media");
  const upload = async (file: File) => {
    setBusy(true);
    setError("");
    const fd = new FormData();
    fd.set("file", file);
    const res = await uploadSiteImage(fd);
    setBusy(false);
    if (res.error) setError(res.error);
    else if (res.path) setPath(res.path);
  };
  return (
    <div className="grid gap-1 sm:col-span-2">
      <span>Picture</span>
      <div className="flex flex-wrap items-center gap-2">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of any path or link
          <img src={preview} alt="" className="h-12 w-20 rounded border object-cover" />
        ) : null}
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 hover:bg-secondary">
          <ImagePlus className="size-4" aria-hidden="true" /> {busy ? "Uploading…" : "Upload photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        <input
          name="image_path"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          aria-label="Picture path or link"
          className={`${field} min-w-0 flex-1 basis-48`}
          placeholder="or paste a path or https:// link"
        />
      </div>
      <span className="text-xs text-muted-foreground">
        Best size: 1600 × 600 pixels. JPG, PNG, WebP or AVIF, up to 5 MB.
      </span>
      {error ? (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}

const sectionLabel: Record<string, string> = {
  hero: "Hero slider",
  categories: "Shop by category",
  flash_sale: "Flash sale",
  featured: "Featured products",
  best_sellers: "Best sellers",
  new_arrivals: "New arrivals",
  trending: "Trending now",
  promo: "Promotion",
  recommended: "Recommended for you",
  testimonials: "Customer Reviews",
  trust: "Delivery and payment promises",
  newsletter: "Newsletter sign-up",
  product_list: "Product list",
  all_products: "All products",
  social: "Follow us (social links)",
};

/** Texts each section lets you change, beyond its title. Empty boxes keep the built-in wording. */
const sectionTexts: Record<string, { key: string; label: string; long?: boolean }[]> = {
  trust: [1, 2, 3, 4].flatMap((n) => [
    { key: `item${n}_title`, label: `Point ${n}: heading` },
    { key: `item${n}_text`, label: `Point ${n}: text`, long: true },
  ]),
  newsletter: [{ key: "text", label: "Text under the heading", long: true }],
  social: [{ key: "text", label: "Text under the heading", long: true }],
};

const defaultTitles: Record<string, string> = {
  trust: "Why Sadid Mart",
  newsletter: "Hear about offers first",
  social: "Stay with us",
  categories: "Categories",
  promo: "Offer collections",
};

export function SectionsForm({
  sections,
}: {
  sections: { id: string; kind: string; title: string | null; is_active: boolean; config?: Record<string, unknown> }[];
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
              placeholder={defaultTitles[sec.kind] ?? sectionLabel[sec.kind] ?? "Default title"}
              aria-label={`Title for ${sectionLabel[sec.kind] ?? sec.kind}`}
              className="h-8 min-w-0 flex-1 basis-40 rounded-md border border-input bg-background px-2"
            />
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name={`active-${sec.id}`} defaultChecked={sec.is_active} /> Show
            </label>
            <button
              type="submit"
              formAction={deleteSection.bind(null, sec.id)}
              className="rounded border p-2 text-destructive sm:p-1"
              aria-label={`Delete the ${sec.title || sectionLabel[sec.kind] || sec.kind} section`}
              onClick={(e) => {
                if (!window.confirm("Remove this section from the homepage?")) e.preventDefault();
              }}
            >
              <Trash2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => move(i, -1)}
              disabled={i === 0}
              className="rounded border p-2 disabled:opacity-30 sm:p-1"
              aria-label="Move up"
            >
              <ArrowUp className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => move(i, 1)}
              disabled={i === list.length - 1}
              className="rounded border p-2 disabled:opacity-30 sm:p-1"
              aria-label="Move down"
            >
              <ArrowDown className="size-3.5" />
            </button>
            {sectionTexts[sec.kind] ? (
              <details className="w-full rounded-md bg-secondary/60 px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium text-primary">Edit text</summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {sectionTexts[sec.kind].map((f) => {
                    const value = typeof sec.config?.[f.key] === "string" ? (sec.config[f.key] as string) : "";
                    return (
                      <label
                        key={f.key}
                        className={`grid gap-1 text-xs text-muted-foreground ${f.long ? "sm:col-span-1" : ""}`}
                      >
                        {f.label}
                        {f.long ? (
                          <textarea
                            name={`cfg-${sec.id}-${f.key}`}
                            defaultValue={value}
                            rows={2}
                            maxLength={300}
                            placeholder="Leave empty to keep the built-in text"
                            className="rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground"
                          />
                        ) : (
                          <input
                            name={`cfg-${sec.id}-${f.key}`}
                            defaultValue={value}
                            maxLength={80}
                            placeholder="Leave empty to keep the built-in text"
                            className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </details>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          Save homepage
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
        Section type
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
        Headline{kind === "product_list" ? "" : " (optional)"}
        <input
          name="title"
          required={kind === "product_list"}
          placeholder={kind === "product_list" ? "e.g. Winter clothing" : "Default title"}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
        />
      </label>
      {kind === "product_list" ? (
        <>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Category
            <select
              name="category_slug"
              defaultValue=""
              className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Organise
            <select
              name="sort"
              defaultValue="newest"
              className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              <option value="newest">Newest</option>
              <option value="best">Best selling</option>
              <option value="discount">Biggest discount</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="rating">Top rated</option>
            </select>
          </label>
        </>
      ) : (
        <span className="sm:col-span-2" />
      )}
      <Button type="submit" size="sm" disabled={pending}>
        Add section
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
        Headline
        <input name="title" defaultValue={page.title} className={field} required />
      </label>
      <label className="grid gap-1">
        Content
        <textarea
          name="body"
          defaultValue={page.body}
          rows={18}
          className="rounded-md border border-input bg-background px-3 py-2 font-[inherit] leading-relaxed"
        />
        <span className="text-xs text-muted-foreground">
          Leave a blank line between blocks. Start a line with “## ” for a heading, “- ” for a list item, or write “Q:”
          and “A:” lines for a question and answer. Leave it empty to show the starting template.
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          Search title
          <input name="seo_title" maxLength={70} defaultValue={page.seo_title ?? ""} className={field} />
        </label>
        <label className="grid gap-1">
          Search description
          <input name="seo_description" maxLength={170} defaultValue={page.seo_description ?? ""} className={field} />
        </label>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_published" defaultChecked={page.is_published} /> Published
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          Save page
        </Button>
        <a href={`/${page.slug}`} target="_blank" className="text-primary hover:underline">
          View page
        </a>
        <Msg s={s} />
      </div>
    </form>
  );
}

export type TestimonialRow = {
  id: string;
  customer_name: string;
  location: string | null;
  body: string;
  rating: number | null;
  position: number;
  is_published: boolean;
  photo_path: string | null;
};

/** Photo for a review: upload, or paste a path or link. */
function ReviewPhoto({ initial }: { initial: string }) {
  const [path, setPath] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = mediaUrl(path, "site-media");
  const upload = async (file: File) => {
    setBusy(true);
    setError("");
    const fd = new FormData();
    fd.set("file", file);
    fd.set("folder", "reviews");
    const res = await uploadSiteImage(fd);
    setBusy(false);
    if (res.error) setError(res.error);
    else if (res.path) setPath(res.path);
  };
  return (
    <div className="grid gap-1 sm:col-span-4">
      <span>Photo (optional)</span>
      <div className="flex flex-wrap items-center gap-2">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of any path or link
          <img src={preview} alt="" className="size-12 rounded-full border object-cover" />
        ) : null}
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 hover:bg-secondary">
          <ImagePlus className="size-4" aria-hidden="true" /> {busy ? "Uploading…" : "Upload photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        <input
          name="photo_path"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          aria-label="Photo path or link"
          className={`${field} min-w-0 flex-1 basis-48`}
          placeholder="or paste a path or https:// link"
        />
        {path ? (
          <button type="button" onClick={() => setPath("")} className="text-sm text-destructive hover:underline">
            Remove photo
          </button>
        ) : null}
      </div>
      {error ? (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** An admin-written promotional review for the homepage "Customer Reviews" section. */
export function TestimonialForm({ t }: { t?: TestimonialRow }) {
  const [s, action, pending] = useActionState(saveTestimonial, {});
  return (
    <form action={action} className="grid gap-3 text-sm sm:grid-cols-4">
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <label className="grid gap-1">
        Display name
        <input name="customer_name" defaultValue={t?.customer_name} className={field} required maxLength={80} />
      </label>
      <label className="grid gap-1">
        Area (optional)
        <input name="location" defaultValue={t?.location ?? ""} className={field} maxLength={80} placeholder="Dhaka" />
      </label>
      <label className="grid gap-1">
        Stars
        <select name="rating" defaultValue={String(t?.rating ?? 5)} className={field}>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        Display order (lowest first)
        <input name="position" type="number" min={0} defaultValue={t?.position ?? 0} className={field} />
      </label>
      <label className="grid gap-1 sm:col-span-4">
        Review text
        <textarea
          name="body"
          defaultValue={t?.body}
          rows={3}
          required
          maxLength={500}
          className="rounded-md border border-input bg-background px-3 py-2"
        />
      </label>
      <ReviewPhoto initial={t?.photo_path ?? ""} />
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_published" defaultChecked={t?.is_published ?? true} /> Published
      </label>
      <div className="flex items-center gap-3 sm:col-span-3">
        <Button type="submit" size="sm" disabled={pending}>
          {t ? "Save review" : "Add review"}
        </Button>
        <Msg s={s} />
      </div>
    </form>
  );
}
