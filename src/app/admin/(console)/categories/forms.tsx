"use client";
import { useState } from "react";
import { ActionForm, field, SubmitButton } from "@/components/admin/action-form";
import { NameAndSlug } from "@/components/admin/name-slug";
import { PictureInput } from "@/components/admin/picture-field";
import { saveCategory } from "./actions";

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
  image_path: string | null;
  depth: number;
  product_count: number;
};

export function CategoryForm({ category, categories }: { category?: CategoryRow; categories: CategoryRow[] }) {
  // Not itself, and nothing inside it: the list comes in tree order, so those follow it with a greater depth.
  const at = categories.findIndex((c) => c.id === category?.id);
  const after = at < 0 ? -1 : categories.findIndex((c, i) => i > at && c.depth <= categories[at]!.depth);
  const parents = at < 0 ? categories : [...categories.slice(0, at), ...(after < 0 ? [] : categories.slice(after))];
  return (
    <ActionForm action={saveCategory} resetOnSuccess={!category} className="text-sm">
      <input type="hidden" name="id" value={category?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <NameAndSlug name={category?.name} slug={category?.slug} />
        <label className="grid gap-1">
          Inside
          <select name="parent_id" defaultValue={category?.parent_id ?? ""} className={field}>
            <option value="">Top level</option>
            {parents.map((c) => (
              <option key={c.id} value={c.id}>
                {"\u00a0\u00a0".repeat(c.depth)}
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Position
          <input name="position" type="number" min={0} defaultValue={category?.position ?? 0} className={field} />
        </label>
        <PictureInput
          name="image_path"
          area="category"
          label="Picture"
          hint="Square, for the list of categories. Without one, the picture of its best-selling product is shown."
          value={category?.image_path ?? null}
          shapes={[
            { label: "Square", value: 1 },
            { label: "Free", value: null },
          ]}
          className="sm:col-span-2"
        />
        <label className="grid gap-1 sm:col-span-2">
          Description
          <textarea
            name="description"
            rows={2}
            maxLength={1000}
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
          <input type="checkbox" name="show_in_nav" defaultChecked={category?.show_in_nav ?? false} /> Show as a button
          in the main navigation bar (up to 3)
        </label>
      </div>
      <SubmitButton pendingText="Saving…">{category ? "Save category" : "Add a category"}</SubmitButton>
    </ActionForm>
  );
}

export function EditToggle({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <div className="mt-2 rounded-md border bg-background p-3">
      {children}
      <button
        type="button"
        className="mt-2 h-9 text-sm text-muted-foreground hover:text-foreground"
        onClick={() => setOpen(false)}
      >
        Close
      </button>
    </div>
  ) : (
    <button type="button" className="h-8 text-sm text-primary hover:underline" onClick={() => setOpen(true)}>
      {label}
    </button>
  );
}
