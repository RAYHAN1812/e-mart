"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { PictureField } from "@/components/admin/picture-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { bnDateTime } from "@/lib/bn";
import type { BannerDraft } from "@/lib/content/home-draft";
import { mediaUrl } from "@/lib/media";
import { reordered, useReorder } from "@/lib/use-reorder";
import { Field, field, HomeRow } from "./home-bits";

type Place = BannerDraft["placement"];
export type Category = { id: string; slug: string; name: string };
export type ListProps<T> = {
  items: T[];
  onChange: (change: (all: T[]) => T[]) => void;
  /** Rows whose fields are open. */
  open: Set<string>;
  onOpen: (id: string, open: boolean) => void;
  /** What stopped the last save, shown at its row. */
  problem: { at: string; message: string } | null;
  onUploaded: (path: string) => void;
  categories: Category[];
};

const PLACES: { place: Place; title: string; hint: string; add: string }[] = [
  {
    place: "hero",
    title: "Homepage slider",
    hint: "Large pictures at the top of the home page. Best at 2100 × 900 pixels for computers and 1080 × 1080 for phones.",
    add: "Add a slide",
  },
  {
    place: "promo_strip",
    title: "Announcement bar",
    hint: "Lines at the very top of every page. Lines that are shown follow each other.",
    add: "Add an announcement",
  },
  {
    place: "category",
    title: "Category pages",
    hint: "A picture above the products of one category, or of every category. Best at 1600 × 400 pixels.",
    add: "Add a category banner",
  },
  {
    place: "popup",
    title: "Popup",
    hint: "Opens a few seconds after a visitor arrives, at most once a day. The first one that is shown is used.",
    add: "Add a popup",
  },
];
const FREE = { label: "Free", value: null };
const SHAPES: Record<Place, { label: string; value: number | null }[]> = {
  hero: [FREE, { label: "Slider 21:9", value: 21 / 9 }, { label: "16:9", value: 16 / 9 }],
  promo_strip: [],
  category: [FREE, { label: "Banner 4:1", value: 4 }, { label: "3:1", value: 3 }],
  popup: [FREE, { label: "Square", value: 1 }, { label: "4:3", value: 4 / 3 }],
};
export const PHONE_SHAPES = [
  FREE,
  { label: "Square", value: 1 },
  { label: "4:5", value: 4 / 5 },
  { label: "16:9", value: 16 / 9 },
];

/** The time boxes show Dhaka time, whatever the computer is set to. */
const toBox = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 6 * 3600_000).toISOString().slice(0, 16) : "";
const fromBox = (v: string) => (v ? new Date(`${v}:00+06:00`).toISOString() : null);

function state(b: BannerDraft, now: number) {
  if (!b.is_active) return <Badge>Hidden</Badge>;
  if (b.ends_at && new Date(b.ends_at).getTime() <= now) return <Badge>Ended</Badge>;
  if (b.starts_at && new Date(b.starts_at).getTime() > now)
    return <Badge tone="warning">Starts {bnDateTime(b.starts_at)}</Badge>;
  return b.ends_at ? <Badge tone="success">Until {bnDateTime(b.ends_at)}</Badge> : null;
}

export const WORDS_AT = [
  ["none", "Not shown"],
  ["left", "Left"],
  ["center", "Middle"],
  ["right", "Right"],
] as const;

export function HomeBanners({ tickerText, ...list }: ListProps<BannerDraft> & { tickerText: string }) {
  return (
    <div className="space-y-6">
      {PLACES.map((p) => (
        <section key={p.place} aria-label={p.title} className="space-y-2">
          <h3 className="text-sm font-medium">{p.title}</h3>
          <p className="text-xs text-muted-foreground">{p.hint}</p>
          {p.place === "promo_strip" && tickerText ? (
            <p role="note" className="rounded-md bg-warning/10 px-3 py-2 text-xs">
              Settings → Storefront has its own announcement text, “{tickerText}”, and it is shown instead of these
              lines. Empty it there to use them.
            </p>
          ) : null}
          <PlaceList {...list} place={p.place} add={p.add} />
        </section>
      ))}
    </div>
  );
}

function PlaceList({
  place,
  add,
  items,
  onChange,
  open,
  onOpen,
  problem,
  onUploaded,
  categories,
}: ListProps<BannerDraft> & { place: Place; add: string }) {
  const [now] = useState(() => Date.now());
  const own = items.filter((b) => b.placement === place);
  /** Changes the rows of this place and leaves the others where they are. */
  const change = (next: (own: BannerDraft[]) => BannerDraft[]) =>
    onChange((all) => [...all.filter((b) => b.placement !== place), ...next(all.filter((b) => b.placement === place))]);
  const move = (from: number, to: number) => change((l) => reordered(l, from, to));
  const reorder = useReorder(move);
  const patch = (id: string, p: Partial<BannerDraft>) =>
    onChange((all) => all.map((b) => (b.id === id ? { ...b, ...p } : b)));
  return (
    <>
      {own.length ? (
        <ul className="space-y-2">
          {own.map((b, i) => (
            <HomeRow
              key={b.id}
              id={b.id}
              index={i}
              count={own.length}
              name={b.title || "New banner"}
              picture={mediaUrl(b.image_path, "site-media")}
              badge={state(b, now)}
              shown={b.is_active}
              open={open.has(b.id)}
              problem={problem?.at === b.id ? problem.message : undefined}
              removeQuestion="Remove it?"
              reorder={reorder}
              onShow={(is_active) => patch(b.id, { is_active })}
              onMove={(to) => move(i, to)}
              onOpen={() => onOpen(b.id, !open.has(b.id))}
              onRemove={() => onChange((all) => all.filter((x) => x.id !== b.id))}
            >
              <BannerFields b={b} set={(p) => patch(b.id, p)} onUploaded={onUploaded} categories={categories} />
            </HomeRow>
          ))}
        </ul>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          const id = crypto.randomUUID();
          onChange((all) => [
            ...all,
            {
              id,
              placement: place,
              title: null,
              subtitle: null,
              alt: null,
              image_path: null,
              mobile_image_path: null,
              text_position: "none",
              link_url: null,
              cta_label: null,
              category_id: null,
              starts_at: null,
              ends_at: null,
              is_active: true,
            },
          ]);
          onOpen(id, true);
        }}
      >
        <Plus aria-hidden="true" /> {add}
      </Button>
    </>
  );
}

function BannerFields({
  b,
  set,
  onUploaded,
  categories,
}: {
  b: BannerDraft;
  set: (p: Partial<BannerDraft>) => void;
  onUploaded: (path: string) => void;
  categories: Category[];
}) {
  const strip = b.placement === "promo_strip";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {strip ? null : (
        <>
          <PictureField
            area="site"
            label={b.placement === "popup" ? "Picture" : "Computer picture"}
            value={b.image_path ?? ""}
            shapes={SHAPES[b.placement]}
            onUploaded={onUploaded}
            onChange={(p) => set({ image_path: p.path })}
          />
          <PictureField
            area="site"
            label="Phone picture"
            hint="Optional. Phones show this one instead."
            value={b.mobile_image_path ?? ""}
            shapes={PHONE_SHAPES}
            onUploaded={onUploaded}
            onChange={(p) => set({ mobile_image_path: p.path })}
          />
        </>
      )}
      <Field label={strip ? "Announcement" : "Headline"} className={strip ? "sm:col-span-2" : undefined}>
        <input
          value={b.title ?? ""}
          onChange={(e) => set({ title: e.target.value })}
          maxLength={120}
          className={field}
        />
      </Field>
      {strip ? null : (
        <>
          <Field label="Subtitle">
            <input
              value={b.subtitle ?? ""}
              onChange={(e) => set({ subtitle: e.target.value })}
              maxLength={200}
              className={field}
            />
          </Field>
          <WordsAt value={b.text_position} onChange={(text_position) => set({ text_position })} />
          <Field label="Button text" hint="Shown together with the headline.">
            <input
              value={b.cta_label ?? ""}
              onChange={(e) => set({ cta_label: e.target.value })}
              maxLength={40}
              className={field}
            />
          </Field>
        </>
      )}
      <LinkField value={b.link_url} onChange={(link_url) => set({ link_url })} />
      {strip ? null : (
        <Field label="Picture description" hint="For screen readers and Google. Empty: the headline is used.">
          <input value={b.alt ?? ""} onChange={(e) => set({ alt: e.target.value })} maxLength={200} className={field} />
        </Field>
      )}
      {b.placement === "category" ? (
        <Field label="Category">
          <select
            value={b.category_id ?? ""}
            onChange={(e) => set({ category_id: e.target.value || null })}
            className={field}
          >
            <option value="">Every category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="Starts" hint="Dhaka time. Empty: right away.">
        <input
          type="datetime-local"
          value={toBox(b.starts_at)}
          onChange={(e) => set({ starts_at: fromBox(e.target.value) })}
          className={field}
        />
      </Field>
      <Field label="Ends" hint="Empty: until you hide it.">
        <input
          type="datetime-local"
          value={toBox(b.ends_at)}
          onChange={(e) => set({ ends_at: fromBox(e.target.value) })}
          className={field}
        />
      </Field>
      <Field label="Where">
        <select value={b.placement} onChange={(e) => set({ placement: e.target.value as Place })} className={field}>
          {PLACES.map((p) => (
            <option key={p.place} value={p.place}>
              {p.title}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

export function WordsAt({
  value,
  onChange,
}: {
  value: BannerDraft["text_position"];
  onChange: (v: BannerDraft["text_position"]) => void;
}) {
  return (
    <Field
      label="Headline, subtitle and button on the picture"
      hint="“Not shown” when the words are already in the picture."
    >
      <select value={value} onChange={(e) => onChange(e.target.value as typeof value)} className={field}>
        {WORDS_AT.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function LinkField({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  return (
    <Field label="Link" hint="A page of the shop, such as /offers, or an https:// address.">
      <input
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        maxLength={300}
        list="home-links"
        inputMode="url"
        className={field}
      />
    </Field>
  );
}
