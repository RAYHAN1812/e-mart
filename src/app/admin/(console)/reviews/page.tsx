import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck } from "lucide-react";
import { Rating } from "@/components/store/rating";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { moderateReview } from "./actions";

export const metadata: Metadata = { title: "Reviews" };
const tabs = [
  ["pending", "Pending"],
  ["approved", "Published"],
  ["rejected", "Rejected"],
] as const;

export default function ReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold">Reviews</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  product_id: string;
  rating: number;
  title: string | null;
  body: string | null;
  is_verified: boolean;
  reply: string | null;
  created_at: string;
  product: { name: string; slug: string } | null;
};

async function Content({ searchParams }: Pick<PageProps<"/admin/reviews">, "searchParams">) {
  await requirePermission("reviews.moderate");
  const sp = await searchParams;
  const status = tabs.some(([k]) => k === sp.status) ? (sp.status as string) : "pending";
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("reviews")
    .select("id, product_id, rating, title, body, is_verified, reply, created_at, product:products(name, slug)")
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as Row[];
  return (
    <>
      <nav aria-label="Review status" className="flex gap-1">
        {tabs.map(([k, l]) => (
          <Link
            key={k}
            href={`/admin/reviews?status=${k}`}
            aria-current={status === k ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm",
              status === k ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
            )}
          >
            {l}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">No reviews here.</p>
      ) : null}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-lg border bg-card p-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <Rating value={r.rating} count={0} className="[&>span:last-child]:hidden" />
              {r.is_verified ? (
                <span className="inline-flex items-center gap-1 text-xs text-success">
                  <BadgeCheck className="size-3.5" aria-hidden="true" /> Verified purchase
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">Not a verified purchase</span>
              )}
              <span className="ml-auto text-xs text-muted-foreground">
                {new Date(r.created_at).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Dhaka",
                })}
              </span>
            </div>
            {r.product ? (
              <Link
                href={`/product/${r.product.slug}`}
                target="_blank"
                className="mt-1 block text-xs text-primary hover:underline"
              >
                {r.product.name}
              </Link>
            ) : null}
            {r.title ? <p className="mt-2 font-medium">{r.title}</p> : null}
            {r.body ? <p className="mt-1 whitespace-pre-line">{r.body}</p> : null}
            <form action={moderateReview} className="mt-3 grid gap-2">
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="productId" value={r.product_id} />
              <textarea
                name="reply"
                rows={2}
                maxLength={2000}
                defaultValue={r.reply ?? ""}
                placeholder="Public reply (optional)"
                aria-label="Public reply"
                className="rounded-md border border-input bg-background px-3 py-2"
              />
              <div className="flex gap-2">
                {status !== "approved" ? (
                  <Button type="submit" name="status" value="approved" size="sm">
                    Publish
                  </Button>
                ) : (
                  <Button type="submit" name="status" value="approved" size="sm" variant="outline">
                    Save reply
                  </Button>
                )}
                {status !== "rejected" ? (
                  <Button type="submit" name="status" value="rejected" size="sm" variant="outline">
                    Reject
                  </Button>
                ) : null}
              </div>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
