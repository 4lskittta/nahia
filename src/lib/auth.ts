import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/models";

/** The currently authenticated auth user (or null). */
export async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Is the current user the platform operator (SaaS owner)? */
export async function isPlatformAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;

  const { data } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  return data !== null;
}

/** The current user's profile row, or null if not signed in / not onboarded. */
export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return (data as Profile) ?? null;
}

/**
 * Guard for pages that need a fully onboarded user. Redirects to /login if not
 * signed in, /onboarding if signed in but without a profile, or /suspended if
 * the kindergarten's subscription has been suspended by the platform.
 */
export async function requireProfile(): Promise<Profile> {
  const user = await getUser();
  if (!user) redirect("/login");

  const profile = await getProfile();
  if (!profile) redirect("/onboarding");

  // Subscription gate: a suspended kindergarten blocks all its users.
  const supabase = await createClient();
  const { data: kg } = await supabase
    .from("kindergartens")
    .select("status")
    .eq("id", profile.kindergarten_id)
    .maybeSingle();
  if ((kg as { status: string } | null)?.status === "suspended") {
    redirect("/suspended");
  }

  return profile;
}

/** Home path for a given role. */
export function roleHome(role: Profile["role"]): string {
  return `/${role}`;
}
