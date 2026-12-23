import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { lookupFor, slugExists } from "@/lib/seo/not-found";
import { sessionCookie } from "@/lib/supabase/session-cookie";

/**
 * Refreshes the Supabase session cookie on each request and sends signed-out visitors
 * from /admin and /account to the matching sign-in page. This is an optimistic check only:
 * pages and actions re-check the user and permissions.
 */
const publicAccountPaths = new Set(["/account/login", "/account/reset-password"]);

function loginFor(request: NextRequest): URL | null {
  const path = request.nextUrl.pathname;
  const target =
    path.startsWith("/admin") && path !== "/admin/login"
      ? "/admin/login"
      : (path === "/account" || path.startsWith("/account/")) && !publicAccountPaths.has(path)
        ? "/account/login"
        : null;
  if (!target) return null;
  const to = new URL(target, request.url);
  to.searchParams.set("next", path);
  return to;
}

/** Answers 404 for catalog URLs that don't exist, rendering the store's not-found page. */
async function notFoundResponse(request: NextRequest): Promise<NextResponse | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (request.headers.get("rsc") || request.headers.get("next-action")) return null;
  const lookup = lookupFor(request.nextUrl.pathname);
  if (!lookup) return null;
  // Staff preview of an unpublished landing page: the page itself checks sign-in and permission.
  if (lookup !== "missing" && lookup.table === "landing_pages" && request.nextUrl.searchParams.get("preview") === "1")
    return null;
  if (lookup !== "missing" && (await slugExists(lookup.table, lookup.slug))) return null;
  return NextResponse.rewrite(new URL("/__not-found", request.url), { status: 404 });
}

/** Nothing a shopper or a courier sends is larger than this. Only staff pages take pictures. */
const MAX_PUBLIC_BODY = 256 * 1024;
const tooLarge = (request: NextRequest) =>
  Number(request.headers.get("content-length") ?? 0) > MAX_PUBLIC_BODY &&
  !request.nextUrl.pathname.startsWith("/admin");

export async function proxy(request: NextRequest) {
  if (tooLarge(request)) return new NextResponse("The request is too large.", { status: 413 });
  const missing = await notFoundResponse(request);
  if (missing) return missing;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const login = loginFor(request);
  if (!url || !key) return login ? NextResponse.redirect(login) : NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookieOptions: sessionCookie,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (login && !data?.claims) return NextResponse.redirect(login);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|samples/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif)$).*)"],
};
