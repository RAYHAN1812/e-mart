import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { classifyPath, deviceOf, isBot, sourceOf } from "@/lib/analytics";
import { allow, clientIp } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const id = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const body = z.object({
  v: id,
  s: id,
  p: z.string().max(300),
  ref: z.string().max(300).optional(),
  utm: z.string().max(60).optional(),
  n: z.boolean().optional(),
});

/** Anonymous page-view beacon. It never fails the page: every problem is answered with 204. */
export async function POST(req: NextRequest) {
  const done = () => new NextResponse(null, { status: 204 });
  try {
    const ua = req.headers.get("user-agent") ?? "";
    if (isBot(ua) || req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") return done();
    const parsed = body.safeParse(await req.json());
    if (!parsed.success) return done();
    const page = classifyPath(parsed.data.p);
    if (!page) return done();
    const ip = await clientIp();
    if (ip && !(await allow("track", ip, 120, 60))) return done();
    const country = (req.headers.get("x-vercel-ip-country") ?? "").toUpperCase();
    const { error } = await createSupabaseAdminClient()
      .from("analytics_events")
      .insert({
        visitor_id: parsed.data.v,
        session_id: parsed.data.s,
        kind: page.kind,
        path: page.path,
        source: sourceOf(parsed.data.utm ?? "", parsed.data.ref ?? "", req.nextUrl.hostname),
        device: deviceOf(ua),
        country: /^[A-Z]{2}$/.test(country) ? country : null,
        is_new_visitor: parsed.data.n === true,
      });
    if (error) console.error("analytics insert failed", error.message);
  } catch (e) {
    console.error("analytics beacon failed", e instanceof Error ? e.message : e);
  }
  return done();
}
