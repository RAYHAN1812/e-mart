import { isMediaArea, isStoredPath, MEDIA_AREAS, type MediaArea } from "@/lib/media-areas";
import { can } from "@/lib/auth/permissions";
import { getStaffContext } from "@/lib/auth/session";
import { mediaUrl } from "@/lib/media";
import { tooMany, within } from "@/lib/rate-limit";
import { storePicture } from "@/lib/stored-media";

const no = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

/** The staff member behind the request when they may change pictures of this area, otherwise the answer to give. */
async function allowed(area: unknown): Promise<{ area: MediaArea; userId: string } | Response> {
  const staff = await getStaffContext();
  if (!staff) return no(401, "You're signed out. Sign in again in another tab, then try again.");
  if (!isMediaArea(area)) return no(400, "Unknown kind of picture.");
  if (!can(staff, MEDIA_AREAS[area].permission)) return no(403, "Your role can't change these pictures.");
  return { area, userId: staff.userId };
}

/** Server actions compare these two by themselves; a route has to do it, so no other site can post here. */
function fromThisSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return !!origin && URL.canParse(origin) && new URL(origin).host === host;
}

/** Stores one picture: a file, or the address of a picture on another site. A route, because actions report no progress. */
export async function POST(req: Request) {
  if (!fromThisSite(req)) return no(403, "Forbidden");
  const form = await req.formData().catch(() => null);
  if (!form) return no(400, "The picture didn't arrive complete. Try again.");
  const staff = await allowed(form.get("area"));
  if (staff instanceof Response) return staff;
  if (!(await within("media", staff.userId))) return no(429, tooMany);
  const link = form.get("link");
  if (typeof link === "string" && link.length > 1000) return no(400, "That link is too long.");
  const stored = await storePicture(staff.area, typeof link === "string" ? link : form.get("file"));
  return "error" in stored
    ? no(400, stored.error)
    : Response.json(stored, { headers: { "cache-control": "no-store" } });
}

/** A stored picture from this site's own address, so the picture editor may read its dots. */
export async function GET(req: Request) {
  const query = new URL(req.url).searchParams;
  const staff = await allowed(query.get("area"));
  if (staff instanceof Response) return staff;
  const path = query.get("path") ?? "";
  if (!isStoredPath(path)) return no(400, "Unknown picture.");
  const file = await fetch(mediaUrl(path, MEDIA_AREAS[staff.area].bucket)!, {
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!file?.ok || !file.body) return no(404, "This picture is no longer in the shop's storage.");
  return new Response(file.body, {
    headers: {
      "content-type": file.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": "private, max-age=600",
      "x-content-type-options": "nosniff",
    },
  });
}
