import type { Metadata } from "next";
import { Suspense } from "react";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EditToggle } from "../categories/forms";
import { deleteTestimonial, setTestimonialPublished } from "../content/actions";
import { TestimonialForm, type TestimonialRow } from "../content/forms";

export const metadata: Metadata = { title: "Customer Reviews" };

export default function CustomerReviewsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">Customer Reviews</h1>
      <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        These are admin-created promotional reviews, not verified customer testimonials. They show on the homepage
        without any verified-purchase badge. Only published reviews appear.
      </p>
      <Suspense fallback={<Skeleton className="h-[50vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("testimonials")
    .select("id, customer_name, location, body, rating, position, is_published, photo_path")
    .order("position")
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as TestimonialRow[];
  return (
    <>
      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">Reviews ({rows.length})</h2>
        <ul className="divide-y border-t">
          {rows.length === 0 ? <li className="px-4 py-3 text-sm text-muted-foreground">No reviews yet.</li> : null}
          {rows.map((r) => (
            <li key={r.id} className="px-4 py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">{r.customer_name}</span>
                <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                  {r.rating ?? 5} <Star className="size-3.5 fill-current" aria-hidden="true" />
                </span>
                <Badge tone={r.is_published ? "success" : "neutral"}>{r.is_published ? "Published" : "Hidden"}</Badge>
                <span className="text-xs text-muted-foreground">Order {r.position}</span>
                <div className="ml-auto flex items-center gap-3">
                  <form action={setTestimonialPublished}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="publish" value={r.is_published ? "0" : "1"} />
                    <button type="submit" className="text-primary hover:underline">
                      {r.is_published ? "Unpublish" : "Publish"}
                    </button>
                  </form>
                  <form action={deleteTestimonial}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="text-destructive hover:underline">
                      Delete
                    </button>
                  </form>
                </div>
              </div>
              <p className="mt-1 line-clamp-2 text-muted-foreground">{r.body}</p>
              <EditToggle label="Edit">
                <TestimonialForm t={r} />
              </EditToggle>
            </li>
          ))}
        </ul>
        <div className="border-t p-4">
          <h3 className="mb-3 text-sm font-medium">Add a review</h3>
          <TestimonialForm />
        </div>
      </section>
    </>
  );
}
