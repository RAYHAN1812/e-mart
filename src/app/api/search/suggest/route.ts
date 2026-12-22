import { NextResponse, type NextRequest } from "next/server";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { mediaUrl } from "@/lib/media";
import { flooded } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const busy = await flooded();
  if (busy) return busy;
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  const empty = { products: [], categories: [] };
  if (q.length < 2) return NextResponse.json(empty);
  const db = createSupabasePublicClient();
  if (!db) return NextResponse.json(empty);
  const { data } = await db.rpc("search_suggest", { p_q: q, p_limit: 6 });
  const result = (data ?? empty) as {
    products: { slug: string; name: string; price: number; image_path: string | null }[];
    categories: { slug: string; name: string }[];
  };
  return NextResponse.json(
    { ...result, products: result.products.map((p) => ({ ...p, image: mediaUrl(p.image_path) })) },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
