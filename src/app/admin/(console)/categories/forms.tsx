"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { saveBrand, saveCategory, type FormState } from "./actions";

export type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  position: number;
  is_active: boolean;
  show_in_nav: boolean;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  depth: number;
  product_count: number;
};
export type BrandRow = { id: string; name: string; slug: string; is_active: boolean; product_count: number };

const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function Msg({ state }: { state: FormState }) {
  if (state.error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="text-sm text-success">
        {state.ok}
      </p>
    );
  return null;
}

export function CategoryForm({
  category,
  categories,
  onDone,
}: {
  category?: CategoryRow;
  categories: CategoryRow[];
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(async (s: FormState, f: FormData) => {
    const r = await saveCategory(s, f);
    if (r.ok) onDone?.();
    return r;
  }, {});
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  return (
    <form action={action} className="grid gap-3 text-sm sm:grid-cols-2">
      <input type="hidden" name="id" value={category?.id ?? ""} />
      <label className="grid gap-1">
        Name
        <input
          name="name"
          className={field}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!category) setSlug(slugify(e.target.value));
          }}
          required
        />
      </label>
      <label className="grid gap-1">
        Slug
        <input name="slug" className={field} value={slug} onChange={(e) => setSlug(slugify(e.target.value))} required />
      </label>
      <label className="grid gap-1">
        Inside
        <select name="parent_id" defaultValue={category?.parent_id ?? ""} className={field}>
          <option value="">Top level</option>
          {categories
            .filter((c) => c.id !== category?.id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {"  ".repeat(c.depth)}
                {c.name}
              </option>
            ))}
        </select>
      </label>
      <label className="grid gap-1">
        Position
        <input name="position" type="number" min={0} defaultValue={category?.position ?? 0} className={field} />
      </label>
      <label className="grid gap-1 sm:col-span-2">
        Description
        <textarea
          name="description"
          rows={2}
          defaultValue={category?.description ?? ""}
          className={`${field} h-auto py-2`}
        />
      </label>
      <label className="grid gap-1">
        Search title
        <input name="seo_title" maxLength={70} defaultValue={category?.seo_title ?? ""} className={field} />
      </label>
      <label className="grid gap-1">
        Search description
        <input
          name="seo_description"
          maxLength={170}
          defaultValue={category?.seo_description ?? ""}
          className={field}
        />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_active" defaultChecked={category?.is_active ?? true} /> Show in the store
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="show_in_nav" defaultChecked={category?.show_in_nav ?? false} /> Show as a button in
        the main navigation bar (up to 3)
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          {category ? "Save category" : "Add a category"}
        </Button>
        <Msg state={state} />
      </div>
    </form>
  );
}

export function BrandForm({ brand, onDone }: { brand?: BrandRow; onDone?: () => void }) {
  const [state, action, pending] = useActionState(async (s: FormState, f: FormData) => {
    const r = await saveBrand(s, f);
    if (r.ok) onDone?.();
    return r;
  }, {});
  const [slug, setSlug] = useState(brand?.slug ?? "");
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 text-sm">
      <input type="hidden" name="id" value={brand?.id ?? ""} />
      <label className="grid gap-1">
        Name
        <input
          name="name"
          className={field}
          defaultValue={brand?.name}
          onChange={(e) => !brand && setSlug(slugify(e.target.value))}
          required
        />
      </label>
      <label className="grid gap-1">
        Slug
        <input name="slug" className={field} value={slug} onChange={(e) => setSlug(slugify(e.target.value))} required />
      </label>
      <label className="flex h-9 items-center gap-2">
        <input type="checkbox" name="is_active" defaultChecked={brand?.is_active ?? true} /> Active
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        {brand ? "Save" : "Add brand"}
      </Button>
      <Msg state={state} />
    </form>
  );
}

export function EditToggle({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <div className="mt-2 rounded-md border bg-background p-3">
      {children}
      <button
        type="button"
        className="mt-2 text-xs text-muted-foreground hover:text-foreground"
        onClick={() => setOpen(false)}
      >
        Close
      </button>
    </div>
  ) : (
    <button type="button" className="text-sm text-primary hover:underline" onClick={() => setOpen(true)}>
      {label}
    </button>
  );
}
