"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CouponState = { ok?: string; error?: string };

const taka = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Math.round(Number(v) * 100)))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0), "টাকার পরিমাণ লিখুন");
const date = z
  .string()
  .trim()
  .transform((v) => (v ? new Date(`${v}:00+06:00`).toISOString() : null));

const schema = z
  .object({
    id: z
      .string()
      .uuid()
      .optional()
      .or(z.literal("").transform(() => undefined)),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,32}$/, "কোড ৩ থেকে ৩২ অক্ষরের: ইংরেজি অক্ষর, সংখ্যা, ড্যাশ বা আন্ডারস্কোর"),
    description: z.string().trim().max(200),
    kind: z.enum(["percent", "fixed", "free_shipping"]),
    percent: z.string().optional(),
    amount: taka,
    max_discount: taka,
    min_subtotal: taka,
    usage_limit: z
      .string()
      .trim()
      .transform((v) => (v ? Number(v) : null)),
    per_customer_limit: z.coerce.number().int().min(1).max(1000),
    starts_at: date,
    ends_at: date,
    first_order_only: z.preprocess((v) => v === "on", z.boolean()),
    is_active: z.preprocess((v) => v === "on", z.boolean()),
    category_ids: z.array(z.string().uuid()).max(50),
  })
  .superRefine((c, ctx) => {
    if (c.kind === "percent" && !(Number(c.percent) >= 1 && Number(c.percent) <= 90))
      ctx.addIssue({ code: "custom", message: "ছাড়ের শতাংশ ১ থেকে ৯০-এর মধ্যে হতে হবে" });
    if (c.kind === "fixed" && !c.amount) ctx.addIssue({ code: "custom", message: "ছাড়ের পরিমাণ লিখুন" });
    if (c.starts_at && c.ends_at && c.ends_at <= c.starts_at)
      ctx.addIssue({ code: "custom", message: "শেষের সময় শুরুর পরে হতে হবে" });
  });

export async function saveCoupon(_: CouponState, form: FormData): Promise<CouponState> {
  await requirePermission("marketing.write");
  const parsed = schema.safeParse({ ...Object.fromEntries(form), category_ids: form.getAll("category_ids") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const c = parsed.data;
  const row = {
    code: c.code,
    description: c.description || null,
    kind: c.kind,
    value: c.kind === "percent" ? Math.round(Number(c.percent)) : c.kind === "fixed" ? c.amount! : 0,
    max_discount: c.kind === "percent" ? c.max_discount : null,
    min_subtotal: c.min_subtotal ?? 0,
    usage_limit: c.usage_limit,
    per_customer_limit: c.per_customer_limit,
    starts_at: c.starts_at,
    ends_at: c.ends_at,
    first_order_only: c.first_order_only,
    is_active: c.is_active,
    category_ids: c.category_ids,
  };
  const db = await createSupabaseServerClient();
  const { error } = c.id ? await db.from("coupons").update(row).eq("id", c.id) : await db.from("coupons").insert(row);
  if (error) return { error: error.message.includes("code") ? "এই কোড আগেই ব্যবহার হয়েছে।" : "কুপন সংরক্ষণ করা যায়নি।" };
  revalidatePath("/admin/coupons");
  return { ok: c.id ? "কুপন সংরক্ষণ হয়েছে।" : `কুপন ${c.code} তৈরি হয়েছে।` };
}
