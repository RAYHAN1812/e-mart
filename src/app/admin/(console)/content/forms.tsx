"use client";
import { ActionForm, field, SubmitButton } from "@/components/admin/action-form";
import { savePage, saveTestimonial } from "./actions";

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
  return (
    <ActionForm action={savePage} className="grid gap-4 space-y-0 text-sm">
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
      <p className="-mt-2 text-xs text-muted-foreground">
        Without the tick, visitors see the starting template instead of your text.
      </p>
      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Saving…">Save page</SubmitButton>
        <a href={`/${page.slug}`} target="_blank" className="text-primary hover:underline">
          View page
        </a>
      </div>
    </ActionForm>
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
};

/** A customer story for the "What customers say" section. Only real customer feedback belongs here. */
export function TestimonialForm({ t }: { t?: TestimonialRow }) {
  return (
    <ActionForm action={saveTestimonial} resetOnSuccess={!t} className="grid gap-3 space-y-0 text-sm sm:grid-cols-4">
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <label className="grid gap-1">
        Customer name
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
        Position
        <input name="position" type="number" min={0} defaultValue={t?.position ?? 0} className={field} />
      </label>
      <label className="grid gap-1 sm:col-span-4">
        What they said
        <textarea
          name="body"
          defaultValue={t?.body}
          rows={2}
          required
          maxLength={500}
          className="rounded-md border border-input bg-background px-3 py-2"
        />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_published" defaultChecked={t?.is_published ?? true} /> Show
      </label>
      <div className="flex items-center gap-3 sm:col-span-3">
        <SubmitButton pendingText="Saving…">{t ? "Save story" : "Add story"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
