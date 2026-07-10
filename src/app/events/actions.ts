"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";

/** Any kindergarten member answers Ирнэ/Ирэхгүй for themselves (upsert). */
export async function rsvpEvent(
  eventId: string,
  status: "yes" | "no",
): Promise<{ ok: boolean }> {
  const profile = await getProfile();
  if (!profile) return { ok: false };

  const supabase = await createClient();
  const { error } = await supabase.from("event_rsvps").upsert(
    {
      event_id: eventId,
      kindergarten_id: profile.kindergarten_id,
      profile_id: profile.id,
      status,
    },
    { onConflict: "event_id,profile_id" },
  );
  revalidatePath("/events");
  return { ok: !error };
}
