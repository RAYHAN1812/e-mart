import { z } from "zod";

export const PRICING_MODES = ["single", "package", "quantity"] as const;
export type PricingMode = (typeof PRICING_MODES)[number];

/** Pictures one product can have. The database has the same limit. */
export const MAX_PICTURES = 20;

/** Maximum money value in paisa (10,000,000 taka = 1,000,000,000 paisa). */
export const MAX_PRICE_PAISA = 1_000_000_000;
/** Maximum delivery charge in paisa (100,000 taka = 10,000,000 paisa). */
export const MAX_DELIVERY_PAISA = 10_000_000;

/** Strictly parses a decimal taka string into integer paisa. Returns null if empty, NaN if invalid. */
export function parseTakaToPaisa(raw: string): number | null {
  const s = raw.trim();
  if (s === "") return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return Number.NaN;
  const n = Number(s);
  if (!Number.isFinite(n)) return Number.NaN;
  return Math.round(n * 100);
}

/** Detects pricing mode from a loaded product's package_select flag and variants. */
export function detectPricingMode(
  packageSelect: boolean,
  variants: { options: Record<string, string> }[],
): PricingMode {
  if (!packageSelect) return "single";
  if (variants.some((v) => v.options._pricing_mode === "quantity")) return "quantity";
  if (variants.length > 0 && variants.every((v) => v.options._qty && Number(v.options._qty) >= 1)) return "quantity";
  return "package";
}

export const paisaSchema = z.number().int().min(0).max(MAX_PRICE_PAISA);
export const deliveryPaisaSchema = z.number().int().min(0).max(MAX_DELIVERY_PAISA);
const text = (max: number) => z.string().trim().max(max);

export const variantSchema = z.object({
  id: z.string().uuid().optional(),
  sku: z
    .string()
    .trim()
    .min(1, "Every item needs a SKU")
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, "SKUs use letters, numbers, dots, dashes and underscores"),
  title: text(80),
  options: z.record(z.string().trim().min(1).max(40), z.string().trim().min(1).max(160)),
  price: paisaSchema.min(1, "Price must be greater than zero"),
  compare_at_price: paisaSchema.nullable(),
  cost_price: paisaSchema.nullable(),
  is_default: z.boolean(),
  is_active: z.boolean(),
  low_stock_threshold: z.number().int().min(0).max(100000),
  track_inventory: z.boolean(),
  initial_stock: z.number().int().min(0).max(1_000_000).optional(),
});

const dots = z.number().int().positive().max(100_000).nullable().optional();
export const pictureSchema = z.object({
  /** Its row in the database. Stays the same when the picture is moved, edited or replaced. */
  id: z.string().uuid().optional(),
  storage_path: z.string().trim().min(1).max(500),
  alt: text(200),
  caption: text(160).optional(),
  description: text(600).optional(),
  width: dots,
  height: dots,
});
export type PictureInput = z.infer<typeof pictureSchema>;
const twice = "The same picture is in the list twice. Delete one of them.";
export const picturesSchema = z
  .array(pictureSchema)
  .max(MAX_PICTURES, `A product can have up to ${MAX_PICTURES} pictures`)
  .refine((all) => new Set(all.map((p) => p.storage_path)).size === all.length, twice);

export const productSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: text(200).min(2, "Give the product a name (at least 2 characters)"),
    slug: z
      .string()
      .trim()
      .min(2, "Web address (slug) must be at least 2 characters")
      .max(120)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slugs use lowercase letters, numbers and single dashes"),
    category_id: z.string().uuid("Choose a category"),
    brand_id: z.string().uuid().nullable(),
    short_description: text(500),
    description: text(20000),
    status: z.enum(["draft", "active", "archived"]),
    is_featured: z.boolean(),
    package_select: z.boolean().optional(),
    text_style: z.unknown().optional(),
    // Optional product-page lines: blank is fine and stored as empty.
    status_line: text(200).optional(),
    estimated_delivery_line: text(200).optional(),
    warranty: text(300),
    delivery_note: text(300),
    extra_delivery_fee: deliveryPaisaSchema,
    delivery_fee_inside: deliveryPaisaSchema.nullable(),
    delivery_fee_outside: deliveryPaisaSchema.nullable(),
    free_delivery_min_qty: z.number().int().min(2).max(99).nullable(),
    seo_title: text(70),
    seo_description: text(170),
    variants: z.array(variantSchema).min(1, "Add at least one variant or package").max(100),
    // Left out when the pictures weren't touched, so saving a price can't change them.
    images: picturesSchema.optional(),
    /** Rows of pictures that were deleted. A picture in neither list was added by a colleague in the meantime: it stays. */
    removed_images: z.array(z.string().uuid()).max(200).optional(),
    /** Files that were uploaded while editing but aren't used after all. */
    unused_files: z.array(z.string().max(500)).max(200).optional(),
    specs: z.array(z.object({ group_name: text(60), label: text(80), value: text(300) })).max(100),
  })
  .superRefine((p, ctx) => {
    if (p.variants.filter((v) => v.is_default).length !== 1) {
      ctx.addIssue({ code: "custom", message: "Choose exactly one default variant or package", path: ["variants"] });
    }
    const skus = p.variants.map((v) => v.sku.toLowerCase());
    if (new Set(skus).size !== skus.length) {
      ctx.addIssue({ code: "custom", message: "Each variant or package needs a unique SKU", path: ["variants"] });
    }
    const isPackage = Boolean(p.package_select);
    const isQtyMode = isPackage && p.variants.some((v) => v.options._pricing_mode === "quantity");
    const seenQtys = new Set<number>();

    p.variants.forEach((v, i) => {
      const label = isPackage ? `Package ${i + 1}` : `Variant ${i + 1}`;
      if (v.compare_at_price !== null && v.compare_at_price <= v.price) {
        ctx.addIssue({
          code: "custom",
          message: `${label}: the compare-at ("was") price must be higher than the selling price`,
          path: ["variants", i, "compare_at_price"],
        });
      }
      if (isPackage) {
        if (!v.title.trim()) {
          ctx.addIssue({
            code: "custom",
            message: `${label}: enter a package title`,
            path: ["variants", i, "title"],
          });
        }
        const rawQty = v.options._qty;
        if (rawQty !== undefined) {
          const qty = Number(rawQty);
          if (!Number.isInteger(qty) || qty < 1 || qty > 1000) {
            ctx.addIssue({
              code: "custom",
              message: `${label}: package quantity must be a whole number between 1 and 1,000`,
              path: ["variants", i, "options", "_qty"],
            });
          } else if (isQtyMode) {
            if (seenQtys.has(qty)) {
              ctx.addIssue({
                code: "custom",
                message: `${label}: quantity ${qty} is already used by another tier`,
                path: ["variants", i, "options", "_qty"],
              });
            }
            seenQtys.add(qty);
          }
        } else if (isQtyMode) {
          ctx.addIssue({
            code: "custom",
            message: `${label}: enter a quantity for quantity-based pricing`,
            path: ["variants", i, "options", "_qty"],
          });
        }
      }
    });
  });

export type ProductInput = z.infer<typeof productSchema>;
