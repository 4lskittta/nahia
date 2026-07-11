import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * SERVICE-ROLE client — bypasses RLS. Server-only ("server-only" import makes
 * any client-side import a build error). Used exclusively for infrastructure
 * reads the acting user is not allowed to make themselves, e.g. loading the
 * push subscriptions of a notification's RECIPIENTS. Never use it to read or
 * write tenant data on behalf of a user — user-scoped clients keep RLS.
 */
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
