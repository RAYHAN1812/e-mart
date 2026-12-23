import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getProductCardsByIds, listProducts } from "@/lib/catalog/queries";
import { flooded } from "@/lib/rate-limit";

const ids = z.array(z.string().uuid()).max(20);

/** Recommendations from the shopper's recently viewed products: same categories, not yet viewed. */
export async function GET(request: NextRequest) {
  const busy = await flooded();
  if (busy) return busy;
  const parsed = ids.safeParse((request.nextUrl.searchParams.get("viewed") ?? "").split(",").filter(Boolean));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product ids" }, { status: 400 });
  const viewed = await getProductCardsByIds(parsed.data.slice(0, 8));
  const categoryIds = [...new Set(viewed.map((v) => v.category_id))];
  if (!categoryIds.length) return NextResponse.json([]);
  const { items } = await listProducts({ categoryIds, excludeIds: parsed.data, sort: "rating", perPage: 10 });
  return NextResponse.json(items);
}
