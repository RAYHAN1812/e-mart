import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { parseBlocks } from "@/lib/content/blocks";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EditToggle } from "../categories/forms";
import { deleteBanner } from "./actions";
import { AddSectionForm, BannerForm, SectionsForm, type BannerRow } from "./forms";

export const metadata: Metadata = { title: "দোকানের কনটেন্ট" };
const placementLabel = {
  hero: "হোমপেজ স্লাইডার",
  promo_strip: "ঘোষণা বার",
  category: "ক্যাটাগরি পাতা",
  popup: "পপআপ",
} as const;

export default function ContentPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <h1 className="text-xl font-semibold">দোকানের কনটেন্ট</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  const [{ data: banners }, { data: sections }, { data: pages }, { data: categories }] = await Promise.all([
    db.from("banners").select("*").order("placement").order("position"),
    db.from("homepage_sections").select("id, kind, title, is_active, position").order("position"),
    db.from("pages").select("slug, title, kind, is_published, body, updated_at").order("kind").order("title"),
    db.from("categories").select("slug, name").eq("is_active", true).order("position"),
  ]);
  return (
    <>
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-1 text-sm font-medium">হোমপেজের বিন্যাস</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          কোন অংশ দেখাবে এবং কোন ক্রমে, তা বাছাই করুন। নতুন অংশ যোগ বা পুরনো অংশ মুছে ফেলতে পারবেন। সবশেষে “সব পণ্য” অংশে
          দোকানের প্রতিটি পণ্য সবসময় দেখায়।
        </p>
        <SectionsForm key={(sections ?? []).map((x) => x.id).join()} sections={sections ?? []} />
        <div className="mt-4 border-t pt-4">
          <h3 className="mb-2 text-sm font-medium">নতুন অংশ যোগ করুন</h3>
          <AddSectionForm categories={categories ?? []} />
        </div>
      </section>

      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">ব্যানার ও ঘোষণা</h2>
        <ul className="divide-y border-t">
          {((banners ?? []) as BannerRow[]).map((b) => (
            <li key={b.id} className="px-4 py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="w-36 text-muted-foreground">{placementLabel[b.placement]}</span>
                <span className="font-medium">{b.title}</span>
                {!b.is_active ? <Badge tone="neutral">লুকানো</Badge> : null}
                {b.ends_at ? (
                  <span className="text-xs text-muted-foreground">
                    শেষ {new Date(b.ends_at).toLocaleDateString("bn-BD", { day: "numeric", month: "short" })}
                  </span>
                ) : null}
                <form action={deleteBanner} className="ml-auto">
                  <input type="hidden" name="id" value={b.id} />
                  <button type="submit" className="text-destructive hover:underline">
                    মুছুন
                  </button>
                </form>
              </div>
              <EditToggle label="সম্পাদনা">
                <BannerForm banner={b} />
              </EditToggle>
            </li>
          ))}
        </ul>
        <div className="border-t p-4">
          <h3 className="mb-3 text-sm font-medium">ব্যানার যোগ করুন</h3>
          <BannerForm />
        </div>
      </section>

      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">পাতা</h2>
        <ul className="divide-y border-t">
          {(pages ?? []).map((p) => (
            <li key={p.slug} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Link href={`/admin/content/pages/${p.slug}`} className="font-medium hover:underline">
                {p.title}
              </Link>
              <span className="text-muted-foreground">/{p.slug}</span>
              {parseBlocks(p.body).length === 0 ? <Badge tone="warning">শুরুর টেমপ্লেট, চালুর আগে দেখে নিন</Badge> : null}
              {!p.is_published ? <Badge tone="neutral">অপ্রকাশিত</Badge> : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
