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
    .min(1, "Every variant needs a SKU")
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, "SKUs use letters, numbers, dots, dashes and underscores"),
  title: text(80),
  options: z.record(z.string().trim().min(1).max(40), z.string().trim().min(1).max(60)),
  price: paisa.min(1, "Price must be more than zero"),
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
    name: text(200).min(2, "Give the product a name"),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slugs use lowercase letters, numbers and single dashes"),
    category_id: z.string().uuid("Choose a category"),
    brand_id: z.string().uuid().nullable(),
    short_description: text(500),
    description: text(20000),
    status: z.enum(["draft", "active", "archived"]),
    is_featured: z.boolean(),
    warranty: text(300),
    delivery_note: text(300),
    extra_delivery_fee: paisa,
    delivery_fee_inside: paisa.nullable(),
    delivery_fee_outside: paisa.nullable(),
    free_delivery_min_qty: z.number().int().min(2).max(99).nullable(),
    seo_title: text(70),
    seo_description: text(170),
    variants: z.array(variantSchema).min(1).max(100),
    images: z.array(z.object({ storage_path: z.string().trim().min(1).max(500), alt: text(200) })).max(20),
    specs: z.array(z.object({ group_name: text(60), label: text(80), value: text(300) })).max(100),
  })
  .superRefine((p, ctx) => {
    if (p.variants.filter((v) => v.is_default).length !== 1)
      ctx.addIssue({ code: "custom", message: "Choose exactly one default variant", path: ["variants"] });
    const skus = p.variants.map((v) => v.sku.toLowerCase());
    if (new Set(skus).size !== skus.length)
      ctx.addIssue({ code: "custom", message: "Each variant needs its own SKU", path: ["variants"] });
    p.variants.forEach((v, i) => {
      if (v.compare_at_price !== null && v.compare_at_price <= v.price)
        ctx.addIssue({
          code: "custom",
          message: `Variant ${i + 1}: the "was" price must be higher than the price`,
          path: ["variants", i],
        });
    });
  });
export type ProductInput = z.infer<typeof productSchema>;
export type SaveState = { error?: string; savedId?: string };

const friendly = (msg: string) =>
  msg.includes("products_slug_key")
    ? "Another product already uses this slug."
    : msg.includes("product_variants_sku_key")
      ? "One of these SKUs is already used by another product."
      : msg.includes("opening stock")
        ? "You can't set opening stock. Ask someone with inventory access."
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
  if (!(file instanceof File)) return { error: "Choose an image." };
  if (!imageTypes.has(file.type)) return { error: "Use a JPG, PNG, WebP or AVIF image." };
  if (file.size > MAX_IMAGE) return { error: "Images must be 5 MB or smaller." };
  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `products/${crypto.randomUUID()}.${ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from("product-media")
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) return { error: "Upload failed. File storage may not be set up yet; you can paste an image URL instead." };
  return { path };
}
