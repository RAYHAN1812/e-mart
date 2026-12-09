import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getProductCardsByIds, getSpecsForProducts } from "@/lib/catalog/queries";

const ids = z.array(z.string().uuid()).max(4);

/** Cards plus specifications for up to four products. Public data only. */
export async function GET(request: NextRequest) {
  const parsed = ids.safeParse((request.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product ids" }, { status: 400 });
  const [cards, specs] = await Promise.all([getProductCardsByIds(parsed.data), getSpecsForProducts(parsed.data)]);
  return NextResponse.json({ cards, specs });
}
