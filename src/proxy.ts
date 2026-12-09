import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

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

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const login = loginFor(request);
  if (!url || !key) return login ? NextResponse.redirect(login) : NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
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
