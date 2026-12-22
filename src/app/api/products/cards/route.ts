import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getProductCardsByIds } from "@/lib/catalog/queries";
import { flooded } from "@/lib/rate-limit";

const ids = z.array(z.string().uuid()).max(48);

/** Product cards for client-side lists (wishlist, recently viewed, compare, cart). Public data only. */
export async function GET(request: NextRequest) {
  const busy = await flooded();
  if (busy) return busy;
  const parsed = ids.safeParse((request.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product ids" }, { status: 400 });
  const rows = await getProductCardsByIds(parsed.data);
  return NextResponse.json(rows);
}
