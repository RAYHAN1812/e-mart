import type { EmailOtpType } from "@supabase/supabase-js";
import { safeLocalPath } from "@/lib/safe-redirect";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const EMAIL_OTP_TYPES: readonly EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * Completes email links and OAuth sign-in. Handles both link styles Supabase sends:
 * `?code=` (sign-in started from this site), `?token_hash=&type=` (custom email templates) and
 * `#access_token=` (admin invites and default templates, finished in the browser by /auth/confirm).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const safeNext = safeLocalPath(params.get("next") ?? "/account", "/account");

  if (code || tokenHash) {
    const supabase = await createSupabaseServerClient();
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(safeNext, request.url));
    } else if (tokenHash && type && EMAIL_OTP_TYPES.includes(type)) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (!error) return NextResponse.redirect(new URL(safeNext, request.url));
    }
  } else if (!params.has("error")) {
    // Links sent by Supabase's own mailer carry the session in the URL #fragment, which only the
    // browser can read; the fragment survives this redirect.
    const confirm = new URL("/auth/confirm", request.url);
    confirm.searchParams.set("next", safeNext);
    return NextResponse.redirect(confirm);
  }
  return NextResponse.redirect(new URL("/account/login?error=link", request.url));
}
