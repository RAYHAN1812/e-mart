"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type LandingState = { ok?: string; error?: string };

const schema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  product_id: z.string().uuid("পণ্য বেছে নিন"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "লিংক শুধু ইংরেজি ছোট হাতের অক্ষর, সংখ্যা ও - দিয়ে লিখুন")
    .max(80),
  title: z.string().trim().min(2, "শিরোনাম লিখুন").max(120),
  headline: z.string().trim().min(2, "মূল শিরোনাম লিখুন").max(200),
  subheadline: z.string().trim().max(400).optional(),
  hero_image_path: z.string().trim().max(500).optional(),
  video_url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || v.startsWith("https://"), "ভিডিও লিংক https:// দিয়ে শুরু হতে হবে")
    .optional(),
  benefits: z.string().max(4000).optional(),
  faqs: z.string().max(8000).optional(),
  offer_text: z.string().trim().max(200).optional(),
  offer_ends_at: z.string().trim().max(40).optional(),
  cta_label: z.string().trim().min(2).max(40),
  show_reviews: z.string().optional(),
  is_published: z.string().optional(),
});

/** One benefit per line. FAQs: question on one line, answer below, blank line between pairs. */
export async function parseBlocks(benefits = "", faqs = "") {
  const b = benefits
    .split("\n")
    .map((l) => l.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean)
    .slice(0, 20);
  const f = faqs
    .split(/\n\s*\n/)
    .map((block) => {
      const [q, ...a] = block.trim().split("\n");
      return { q: (q ?? "").trim(), a: a.join("\n").trim() };
    })
    .filter((x) => x.q && x.a)
    .slice(0, 20);
  return { benefits: b, faqs: f };
}

export async function saveLandingPage(_: LandingState, form: FormData): Promise<LandingState> {
  const ctx = await requirePermission("marketing.write");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const v = parsed.data;
  const { benefits, faqs } = await parseBlocks(v.benefits, v.faqs);
  // datetime-local is Bangladesh time (UTC+6).
  const offerEnds = v.offer_ends_at ? new Date(`${v.offer_ends_at}:00+06:00`) : null;
  if (offerEnds && Number.isNaN(offerEnds.getTime())) return { error: "অফারের শেষ সময় ঠিক নেই।" };
  const row = {
    product_id: v.product_id,
    slug: v.slug,
    title: v.title,
    headline: v.headline,
    subheadline: v.subheadline || null,
    hero_image_path: v.hero_image_path || null,
    video_url: v.video_url || null,
    benefits,
    faqs,
    offer_text: v.offer_text || null,
    offer_ends_at: offerEnds?.toISOString() ?? null,
    cta_label: v.cta_label,
    show_reviews: v.show_reviews === "on",
    is_published: v.is_published === "on",
  };
  const db = await createSupabaseServerClient();
  const res = v.id
    ? await db.from("landing_pages").update(row).eq("id", v.id).select("id, slug").single()
    : await db
        .from("landing_pages")
        .insert({ ...row, created_by: ctx.userId })
        .select("id, slug")
        .single();
  if (res.error) {
    return { error: res.error.code === "23505" ? "এই লিংকটি আগেই ব্যবহার হয়েছে। অন্য লিংক দিন।" : "সংরক্ষণ করা যায়নি।" };
  }
  updateTag(`landing:${res.data.slug}`);
  if (!v.id) redirect(`/admin/landing-pages/${res.data.id}?saved=1`);
  return { ok: "সংরক্ষিত হয়েছে।" };
}

export async function deleteLandingPage(form: FormData) {
  await requirePermission("marketing.write");
  const id = z.string().uuid().parse(form.get("id"));
  const db = await createSupabaseServerClient();
  const { data } = await db.from("landing_pages").delete().eq("id", id).select("slug").maybeSingle();
  if (data?.slug) updateTag(`landing:${data.slug}`);
  redirect("/admin/landing-pages");
}
