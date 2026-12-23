import { z } from "zod";
import { picturesSchema } from "@/lib/admin/product-validation";

const packageSchema = z.object({
  label: z.string().trim().min(1, "Every package needs a label").max(80),
  description: z.string().trim().max(160).default(""),
  price: z.number().int().min(1, "Every package needs a price").max(1_000_000_000),
  compare_at: z.number().int().min(0).max(1_000_000_000).nullable().default(null),
  active: z.boolean().default(true),
  is_default: z.boolean().default(false),
});

/** Input for creating a product from the landing-page editor. Prices are integer paisa. */
export const landingProductSchema = z
  .object({
    name: z.string().trim().min(2, "Give the product a name").max(200),
    description: z.string().trim().max(20000).default(""),
    category_id: z.string().uuid("Choose a category"),
    status: z.enum(["draft", "active"]),
    images: picturesSchema.default([]),
    /** Files that were uploaded here but aren't used after all. */
    unused_files: z.array(z.string().max(500)).max(200).default([]),
    track_stock: z.boolean().default(false),
    stock: z.coerce.number().int().min(0).max(1_000_000).default(0),
    packages: z.array(packageSchema).min(1, "Add at least one package or price").max(8),
  })
  .superRefine((p, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message, path: ["packages"] });
    if (!p.packages.some((x) => x.active)) return issue("At least one package must be available.");
    const defaults = p.packages.filter((x) => x.is_default);
    if (defaults.length !== 1) return issue("Choose exactly one pre-selected package.");
    if (!defaults[0]!.active) return issue("The pre-selected package must be available.");
    const labels = p.packages.map((x) => x.label.toLowerCase());
    if (new Set(labels).size !== labels.length) return issue("Package labels must be different from each other.");
    for (const x of p.packages)
      if (x.compare_at && x.compare_at <= x.price)
        return issue(`${x.label}: the previous price must be higher than the price.`);
  });

export type LandingProductInput = z.infer<typeof landingProductSchema>;

/** SKU for the nth package: stable, unique per product, and independent of the package label. */
export const packageSku = (suffix: string, index: number) => `LP-${suffix}-${index + 1}`.toUpperCase().slice(0, 64);
