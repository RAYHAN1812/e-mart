"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { PictureField } from "@/components/admin/picture-field";
import { Button } from "@/components/ui/button";
import type { BannerDraft, SectionDraft } from "@/lib/content/home-draft";
import { ownText, withText } from "@/lib/content/home-texts";
import { mediaUrl } from "@/lib/media";
import { reordered, useReorder } from "@/lib/use-reorder";
import { cn } from "@/lib/utils";
import { LinkField, PHONE_SHAPES, WordsAt, type Category, type ListProps } from "./home-banners";
import { Field, field, HomeRow } from "./home-bits";

type Kind = SectionDraft["kind"];

/** The name staff see, the title visitors see while staff wrote none, and what fills the section. */
const KINDS: Record<Kind, { name: string; title?: string; about: string }> = {
  hero: { name: "Hero slider", about: "The slides are under “Homepage slider” below." },
  banner: { name: "Picture with a link", about: "A wide picture between two sections, with its own words and link." },
  product_list: { name: "Product list", about: "Ten products of one category, or of all, in the order you choose." },
  categories: { name: "Shop by category", title: "Categories", about: "Pictures come from Categories and brands." },
  brands: { name: "Brands", title: "Brands", about: "Every active brand that has products. Logos come from Brands." },
  flash_sale: {
    name: "Flash sale",
    title: "Flash sale",
    about: "Stays away by itself while no product is on flash sale.",
  },
  featured: { name: "Featured products", title: "Featured products", about: "Products marked as featured." },
  best_sellers: { name: "Best sellers", title: "Best sellers", about: "The products sold most." },
  new_arrivals: { name: "New arrivals", title: "New arrivals", about: "The newest products." },
  trending: { name: "Trending now", title: "Trending now", about: "What visitors look at most these days." },
  promo: { name: "Offer collections", title: "Offer collections", about: "Shortcuts to ready-made offer lists." },
  recommended: {
    name: "Recommended for you",
    title: "Recommended for you",
    about: "Chosen from what the visitor looked at.",
  },
  testimonials: {
    name: "Customer stories",
    title: "What customers say",
    about: "The stories are further down this page.",
  },
  trust: {
    name: "Delivery and payment promises",
    title: "Why shop with us",
    about: "Four points about ordering here.",
  },
  newsletter: {
    name: "Newsletter sign-up",
    title: "Hear about offers first",
    about: "A box for the visitor's email address.",
  },
  all_products: { name: "All products", title: "All products", about: "Every product, page by page. Used once." },
  social: { name: "Follow us (social links)", title: "Stay with us", about: "The links come from Settings." },
};

/** Texts a section lets you change, beyond its title. */
const TEXTS: Partial<Record<Kind, { key: string; label: string; max: number }[]>> = {
  trust: [1, 2, 3, 4].flatMap((n) => [
    { key: `item${n}_title`, label: `Point ${n}: heading`, max: 80 },
    { key: `item${n}_text`, label: `Point ${n}: text`, max: 300 },
  ]),
  newsletter: [{ key: "text", label: "Text under the heading", max: 300 }],
  social: [{ key: "text", label: "Text under the heading", max: 300 }],
};
const SORTS = [
  ["newest", "Newest"],
  ["best", "Best selling"],
  ["discount", "Biggest discount"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["rating", "Top rated"],
] as const;

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function HomeSections({
  items,
  onChange,
  open,
  onOpen,
  problem,
  onUploaded,
  categories,
}: ListProps<SectionDraft>) {
  const [kind, setKind] = useState<Kind>("banner");
  const move = (from: number, to: number) => onChange((l) => reordered(l, from, to));
  const reorder = useReorder(move);
  const patch = (id: string, p: Partial<SectionDraft>) =>
    onChange((l) => l.map((s) => (s.id === id ? { ...s, ...p } : s)));
  return (
    <div className="space-y-3">
      <ol className="space-y-2" aria-label="Sections of the home page">
        {items.map((s, i) => {
          const { name: kindName } = KINDS[s.kind];
          const name = s.title && s.title !== kindName ? `${kindName}: ${s.title}` : kindName;
          return (
            <HomeRow
              key={s.id}
              id={s.id}
              index={i}
              count={items.length}
              name={name}
              picture={s.kind === "banner" ? mediaUrl(str(s.config.image_path), "site-media") : null}
              shown={s.is_active}
              open={open.has(s.id)}
              problem={problem?.at === s.id ? problem.message : undefined}
              removeQuestion="Remove this section?"
              reorder={reorder}
              onShow={(is_active) => patch(s.id, { is_active })}
              onMove={(to) => move(i, to)}
              onOpen={() => onOpen(s.id, !open.has(s.id))}
              onRemove={() => onChange((l) => l.filter((x) => x.id !== s.id))}
            >
              <SectionFields
                s={s}
                set={(p) => patch(s.id, p)}
                // From the newest state: an upload may end long after it began.
                setConfig={(c) =>
                  onChange((l) => l.map((x) => (x.id === s.id ? { ...x, config: { ...x.config, ...c } } : x)))
                }
                onUploaded={onUploaded}
                categories={categories}
              />
            </HomeRow>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Add a section" className="min-w-0 flex-1 basis-56 sm:max-w-xs">
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={field}>
            {Object.entries(KINDS).map(([k, v]) => (
              <option key={k} value={k} disabled={k === "all_products" && items.some((s) => s.kind === k)}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        <Button
          type="button"
          variant="outline"
          className="h-9"
          onClick={() => {
            const id = crypto.randomUUID();
            onChange((l) => [...l, { id, kind, title: null, config: {}, is_active: true }]);
            onOpen(id, true);
          }}
        >
          <Plus aria-hidden="true" /> Add section
        </Button>
        <p className="basis-full text-xs text-muted-foreground">
          {KINDS[kind].about} New sections come at the end; drag them to their place.
        </p>
      </div>
    </div>
  );
}

function SectionFields({
  s,
  set,
  setConfig,
  onUploaded,
  categories,
}: {
  s: SectionDraft;
  set: (p: Partial<SectionDraft>) => void;
  setConfig: (c: Record<string, unknown>) => void;
  onUploaded: (path: string) => void;
  categories: Category[];
}) {
  const c = s.config;
  const kind = KINDS[s.kind];
  const keys = TEXTS[s.kind]?.map((t) => t.key) ?? [];
  const setText = (key: string, value?: string) => set({ config: withText(c, keys, key, value) });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <p className="text-xs text-muted-foreground sm:col-span-2">{kind.about}</p>
      {s.kind === "hero" ? null : (
        <Field label={s.kind === "banner" ? "Headline" : "Title"} className={cn(!TEXTS[s.kind] || "sm:col-span-2")}>
          <input
            value={s.title ?? (c.no_title ? "" : (kind.title ?? ""))}
            onChange={(e) =>
              set({
                title: e.target.value,
                config: { ...c, no_title: kind.title ? !e.target.value.trim() : undefined },
              })
            }
            maxLength={80}
            placeholder={kind.title ? "Empty: no title is shown" : undefined}
            className={field}
          />
        </Field>
      )}
      {TEXTS[s.kind]?.map((t) => {
        const own = ownText(c, t.key);
        const props = {
          value: own ?? "",
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setText(t.key, e.target.value),
          maxLength: t.max,
          placeholder: own === undefined ? "Standard text is shown" : "Empty: not shown",
        };
        return (
          <div key={t.key} className="space-y-1">
            <Field label={t.label}>
              {t.max > 80 ? (
                <textarea {...props} rows={2} className={cn(field, "h-auto py-2")} />
              ) : (
                <input {...props} className={field} />
              )}
            </Field>
            {own ? null : (
              <button
                type="button"
                className="text-xs text-primary underline underline-offset-2"
                aria-label={`${own === undefined ? "Remove" : "Use the standard text for"} ${t.label}`}
                onClick={() => setText(t.key, own === undefined ? "" : undefined)}
              >
                {own === undefined ? "Remove this text" : "Use the standard text"}
              </button>
            )}
          </div>
        );
      })}
      {s.kind === "product_list" ? (
        <>
          <Field label="Category">
            <select
              value={str(c.category_slug)}
              onChange={(e) => setConfig({ category_slug: e.target.value || null })}
              className={field}
            >
              <option value="">All categories</option>
              {categories.map((x) => (
                <option key={x.id} value={x.slug}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Order">
            <select
              value={str(c.sort) || "newest"}
              onChange={(e) => setConfig({ sort: e.target.value })}
              className={field}
            >
              {SORTS.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </>
      ) : null}
      {s.kind === "banner" ? (
        <>
          <Field label="Text">
            <input
              value={str(c.text)}
              onChange={(e) => setConfig({ text: e.target.value })}
              maxLength={200}
              className={field}
            />
          </Field>
          <PictureField
            area="site"
            label="Computer picture"
            hint="Best at 1600 × 400 pixels."
            value={str(c.image_path)}
            onUploaded={onUploaded}
            onChange={(p) => setConfig({ image_path: p.path, image_w: p.width, image_h: p.height })}
          />
          <PictureField
            area="site"
            label="Phone picture"
            hint="Optional. Phones show this one instead."
            value={str(c.mobile_image_path)}
            shapes={PHONE_SHAPES}
            onUploaded={onUploaded}
            onChange={(p) => setConfig({ mobile_image_path: p.path, mobile_w: p.width, mobile_h: p.height })}
          />
          <WordsAt
            value={(str(c.text_position) || "none") as BannerDraft["text_position"]}
            onChange={(text_position) => setConfig({ text_position })}
          />
          <Field label="Button text" hint="Shown together with the headline.">
            <input
              value={str(c.cta_label)}
              onChange={(e) => setConfig({ cta_label: e.target.value })}
              maxLength={40}
              className={field}
            />
          </Field>
          <LinkField value={str(c.link_url)} onChange={(link_url) => setConfig({ link_url })} />
          <Field label="Picture description" hint="For screen readers and Google. Empty: the headline is used.">
            <input
              value={str(c.alt)}
              onChange={(e) => setConfig({ alt: e.target.value })}
              maxLength={200}
              className={field}
            />
          </Field>
        </>
      ) : null}
    </div>
  );
}
