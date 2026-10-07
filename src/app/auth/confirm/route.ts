import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES: EmailOtpType[] = [
  "recovery",
  "signup",
  "email_change",
  "magiclink",
  "invite",
  "email",
];

/**
 * Landing point for the links Supabase mails out (password recovery, email
 * confirmation), using the token-hash flow.
 *
 * WHY NOT /auth/callback: that route exchanges a PKCE `code`, which only works
 * if the link is opened in the SAME browser that asked for the reset — the
 * secret verifier lives in a cookie there. Our parents open mail in the Gmail
 * app, whose webview has none of those cookies, so the exchange always failed
 * ("Холбоосны хугацаа дууссан..."). A token hash carries everything needed, so
 * the link works from any device, browser or in-app viewer.
 *
 * /auth/callback is kept for flows that genuinely use a code.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // Only ever redirect inside our own app — never to an attacker-supplied host.
  const nextParam = searchParams.get("next") ?? "/";
  const next = nextParam.startsWith("/") ? nextParam : "/";

  if (tokenHash && type && ALLOWED_TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  // Expired, already used, or malformed: say so in Mongolian on the login page.
  return NextResponse.redirect(`${origin}/login?error=link`);
}
