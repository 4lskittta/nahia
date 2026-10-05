import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing point for the links Supabase mails out (password recovery, and email
 * confirmation if it is switched on). The link carries a one-time `code` which
 * we trade for a real session here — a Route Handler can write cookies, so the
 * session is live for every page that follows.
 *
 * NOTE: this URL must be listed under Supabase → Authentication → URL
 * Configuration → Redirect URLs, for both localhost and the production domain.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // Only ever redirect inside our own app — never to an attacker-supplied host.
  const nextParam = searchParams.get("next") ?? "/";
  const next = nextParam.startsWith("/") ? nextParam : "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  // Expired or already-used link: say so in Mongolian on the login screen.
  return NextResponse.redirect(`${origin}/login?error=link`);
}
