"use server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const paisa = z.number().int().min(0).max(1_000_000_000);
const text = (max: number) => z.string().trim().max(max);

const variantSchema = z.object({
  id: z.string().uuid().optional(),
  sku: z
    .string()
    .trim()
    .min(1, "প্রতিটি ধরনের SKU লাগবে")
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, "SKUs use letters, numbers, dots, dashes and underscores"),
  title: text(80),
  options: z.record(z.string().trim().min(1).max(40), z.string().trim().min(1).max(60)),
  price: paisa.min(1, "দাম শূন্যের বেশি হতে হবে"),
  compare_at_price: paisa.nullable(),
  cost_price: paisa.nullable(),
  is_default: z.boolean(),
  is_active: z.boolean(),
  low_stock_threshold: z.number().int().min(0).max(100000),
  track_inventory: z.boolean(),
  initial_stock: z.number().int().min(0).max(1_000_000).optional(),
});

const productSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: text(200).min(2, "পণ্যের নাম দিন"),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "লিংকে ইংরেজি ছোট হাতের অক্ষর, সংখ্যা ও একক ড্যাশ ব্যবহার করুন"),
    category_id: z.string().uuid("ক্যাটাগরি বাছাই করুন"),
    brand_id: z.string().uuid().nullable(),
    short_description: text(500),
    description: text(20000),
    status: z.enum(["draft", "active", "archived"]),
    is_featured: z.boolean(),
    warranty: text(300),
    delivery_note: text(300),
    extra_delivery_fee: paisa,
    seo_title: text(70),
    seo_description: text(170),
    variants: z.array(variantSchema).min(1).max(100),
    images: z.array(z.object({ storage_path: z.string().trim().min(1).max(500), alt: text(200) })).max(20),
    specs: z.array(z.object({ group_name: text(60), label: text(80), value: text(300) })).max(100),
  })
  .superRefine((p, ctx) => {
    if (p.variants.filter((v) => v.is_default).length !== 1)
      ctx.addIssue({ code: "custom", message: "ঠিক একটি ডিফল্ট ধরন বাছাই করুন", path: ["variants"] });
    const skus = p.variants.map((v) => v.sku.toLowerCase());
    if (new Set(skus).size !== skus.length)
      ctx.addIssue({ code: "custom", message: "প্রতিটি ধরনের আলাদা SKU লাগবে", path: ["variants"] });
    p.variants.forEach((v, i) => {
      if (v.compare_at_price !== null && v.compare_at_price <= v.price)
        ctx.addIssue({
          code: "custom",
          message: `ধরন ${i + 1}: আগের দাম বর্তমান দামের চেয়ে বেশি হতে হবে`,
          path: ["variants", i],
        });
    });
  });
export type ProductInput = z.infer<typeof productSchema>;
export type SaveState = { error?: string; savedId?: string };

const friendly = (msg: string) =>
  msg.includes("products_slug_key")
    ? "অন্য একটি পণ্য এই লিংক ব্যবহার করছে।"
    : msg.includes("product_variants_sku_key")
      ? "এর একটি SKU অন্য পণ্যে আগেই ব্যবহার হয়েছে।"
      : msg.includes("opening stock")
        ? "আপনি শুরুর স্টক দিতে পারবেন না। স্টকের অনুমতি থাকা কাউকে বলুন।"
        : msg;

export async function saveProduct(input: ProductInput): Promise<SaveState> {
  await requirePermission("products.write");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("admin_save_product", { p: parsed.data });
  if (error) return { error: friendly(error.message) };
  updateTag(CATALOG_TAG);
  return { savedId: data as string };
}

const MAX_IMAGE = 5 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

/** Uploads to the product-media bucket with the staff member's own session, so storage policies apply. */
export async function uploadProductImage(form: FormData): Promise<{ path?: string; error?: string }> {
  await requirePermission("products.write");
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "একটি ছবি বাছাই করুন।" };
  if (!imageTypes.has(file.type)) return { error: "JPG, PNG, WebP বা AVIF ছবি দিন।" };
  if (file.size > MAX_IMAGE) return { error: "ছবি ৫ MB-এর বেশি হতে পারবে না।" };
  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `products/${crypto.randomUUID()}.${ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from("product-media")
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) return { error: "আপলোড হয়নি। ফাইল স্টোরেজ হয়তো এখনো চালু হয়নি; এর বদলে ছবির URL পেস্ট করতে পারেন।" };
  return { path };
}
