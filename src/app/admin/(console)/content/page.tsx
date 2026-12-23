import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { parseBlocks } from "@/lib/content/blocks";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EditToggle } from "../categories/forms";
import { getUiSettings } from "@/lib/ui-settings/get";
import { loadHome } from "@/lib/content/home-store";
import { deleteTestimonial } from "./actions";
import { TestimonialForm, type TestimonialRow } from "./forms";
import { HomeEditor } from "./home-editor";

export const metadata: Metadata = { title: "Storefront content" };

export default function ContentPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <h1 className="text-xl font-semibold">Storefront content</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const ctx = await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  const [home, ui, { data: pages }, { data: categories }, { data: stories }] = await Promise.all([
    loadHome(ctx),
    getUiSettings(),
    db
      .from("pages")
      .select("slug, title, kind, is_published, body, updated_at")
      .order("kind")
      .order("title")
      .throwOnError(),
    db.from("categories").select("id, slug, name").eq("is_active", true).order("position").throwOnError(),
    db
      .from("testimonials")
      .select("id, customer_name, location, body, rating, position, is_published")
      .order("position")
      .throwOnError(),
  ]);
  return (
    <>
      <HomeEditor loaded={home} categories={categories} tickerText={ui.ticker.text ?? ""} />

      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-1 text-sm font-medium">Customer stories</h2>
        <p className="px-4 pb-2 text-xs text-muted-foreground">
          Shown in the “What customers say” section. Add only real feedback from your customers.
        </p>
        <ul className="divide-y border-t">
          {(stories as TestimonialRow[]).map((t) => (
            <li key={t.id} className="px-4 py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">{t.customer_name}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{t.body}</span>
                {!t.is_published ? <Badge tone="neutral">Hidden</Badge> : null}
                <ActionButton
                  action={deleteTestimonial}
                  fields={{ id: t.id }}
                  question={`Delete the story of ${t.customer_name}?`}
                  yes="Delete"
                  aria-label={`Delete the story of ${t.customer_name}`}
                  className="text-destructive"
                >
                  Delete
                </ActionButton>
              </div>
              <EditToggle label="Edit">
                <TestimonialForm t={t} />
              </EditToggle>
            </li>
          ))}
        </ul>
        <div className="border-t p-4">
          <h3 className="mb-3 text-sm font-medium">Add a customer story</h3>
          <TestimonialForm />
        </div>
      </section>

      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">Pages</h2>
        <ul className="divide-y border-t">
          {pages.map((p) => (
            <li key={p.slug} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
              <Link href={`/admin/content/pages/${p.slug}`} className="font-medium hover:underline">
                {p.title}
              </Link>
              <span className="text-muted-foreground">/{p.slug}</span>
              {parseBlocks(p.body).length === 0 ? (
                <Badge tone="warning">Starting template, review before launch</Badge>
              ) : null}
              {!p.is_published ? <Badge tone="neutral">Unpublished</Badge> : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
