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
          <label className="grid gap-1 sm:col-span-2">
            Image path or URL
            <input
              name="image_path"
              defaultValue={banner?.image_path}
              className={field}
              placeholder="/samples/hero-1.jpg or a storage path"
            />
          </label>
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
  testimonials: "Customer stories",
  trust: "Delivery and payment promises",
  newsletter: "Newsletter sign-up",
  product_list: "Product list",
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
              placeholder="Default title"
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
