"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";

type Result = { ok: true } | { ok: false; error: string };

/** Admin-only guard shared by every action here. */
async function requireAdmin() {
  const profile = await getProfile();
  if (!profile || profile.role !== "admin") return null;
  return profile;
}

export async function createClass(name: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.from("classes").insert({
    name: name.trim(),
    kindergarten_id: admin.kindergarten_id,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function addChild(
  fullName: string,
  classId: string,
  photoConsent: boolean,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.from("children").insert({
    full_name: fullName.trim(),
    class_id: classId,
    kindergarten_id: admin.kindergarten_id,
    photo_consent: photoConsent,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Admin turns parent→teacher appreciation (QR display) on/off for their kindergarten. */
export async function setTipsEnabled(enabled: boolean): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_tips_enabled", { p_enabled: enabled });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Paste-a-list onboarding: one name per line → whole class in one call.
 *  Each insert auto-creates the child's standing parent code (DB trigger). */
export async function bulkAddChildren(
  classId: string,
  namesText: string,
  photoConsent: boolean,
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const names = [
    ...new Set(
      namesText
        .split("\n")
        .map((n) => n.trim())
        .filter((n) => n.length > 0),
    ),
  ].slice(0, 60); // sanity cap per batch
  if (names.length === 0) return { ok: false, error: "empty" };

  const supabase = await createClient();
  const { error } = await supabase.from("children").insert(
    names.map((full_name) => ({
      full_name,
      class_id: classId,
      kindergarten_id: admin.kindergarten_id,
      photo_consent: photoConsent,
    })),
  );
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true, count: names.length };
}

export async function renameClass(id: string, name: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("classes")
    .update({ name: name.trim() })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Fails (FK restrict) if the class still has children — surfaced to the UI. */
export async function deleteClass(id: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.from("classes").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function updateChild(
  id: string,
  input: { fullName: string; classId: string; photoConsent: boolean },
): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("children")
    .update({
      full_name: input.fullName.trim(),
      class_id: input.classId,
      photo_consent: input.photoConsent,
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/**
 * Archive (or restore) a child who has left the kindergarten.
 *
 * Preferred over deleteChild: the row stays, so attendance history, the
 * monthly report and the parent's timeline survive. Day-to-day screens filter
 * on `active`, so the child simply leaves the room view.
 */
export async function setChildActive(
  id: string,
  active: boolean,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("children")
    .update({ active, archived_at: active ? null : new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Deletes the child and (via FK cascades) their attendance/activities/links.
 *  Prefer setChildActive() for a child who has simply left — this is for
 *  genuine mistakes, like a name added twice. */
export async function deleteChild(id: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.from("children").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/**
 * End-of-year rollover: move every active child of one class into another, or
 * graduate them (archive) when they leave for school.
 *
 * Without this, September means editing 90 children by hand. Archiving rather
 * than deleting graduates keeps their years of attendance in the reports.
 */
export async function promoteClass(
  fromClassId: string,
  toClassId: string | null,
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (toClassId === fromClassId) return { ok: false, error: "same class" };

  const supabase = await createClient();
  const { data: kids, error: readErr } = await supabase
    .from("children")
    .select("id")
    .eq("class_id", fromClassId)
    .eq("active", true);
  if (readErr) return { ok: false, error: readErr.message };

  const ids = ((kids ?? []) as { id: string }[]).map((k) => k.id);
  if (ids.length === 0) return { ok: true, count: 0 };

  const { error } = await supabase
    .from("children")
    .update(
      toClassId
        ? { class_id: toClassId }
        : { active: false, archived_at: new Date().toISOString() },
    )
    .in("id", ids);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/rollover");
  return { ok: true, count: ids.length };
}

export async function unlinkParent(linkId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("parent_child_links")
    .delete()
    .eq("id", linkId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Revoke an UNUSED invite code (used ones stay for the audit trail). */
export async function revokeInvite(id: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("invites")
    .delete()
    .eq("id", id)
    .is("used_at", null);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function createEvent(
  title: string,
  eventDate: string,
  body: string,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.from("events").insert({
    kindergarten_id: admin.kindergarten_id,
    title: title.trim(),
    body: body.trim() || null,
    event_date: eventDate,
    created_by: admin.id,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/events");
  return { ok: true };
}

export async function deleteEvent(id: string): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/events");
  return { ok: true };
}

/** Upsert one day's menu; empty body deletes the day. */
export async function saveMenuDay(
  menuDate: string,
  body: string,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const trimmed = body.trim();
  const { error } = trimmed
    ? await supabase.from("menus").upsert(
        {
          kindergarten_id: admin.kindergarten_id,
          menu_date: menuDate,
          body: trimmed,
        },
        { onConflict: "kindergarten_id,menu_date" },
      )
    : await supabase
        .from("menus")
        .delete()
        .eq("kindergarten_id", admin.kindergarten_id)
        .eq("menu_date", menuDate);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/menu");
  return { ok: true };
}

export async function postAnnouncement(
  title: string,
  body: string,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { error } = await supabase.from("announcements").insert({
    kindergarten_id: admin.kindergarten_id,
    title: title.trim(),
    body: body.trim() || null,
    created_by: admin.id,
  });
  if (error) return { ok: false, error: error.message };

  // Push-notify everyone in the kindergarten (admin may read kg profiles).
  const { getDictionary } = await import("@/lib/i18n");
  const { sendPushTo } = await import("@/lib/push");
  const t = getDictionary();
  const { data: members } = await supabase
    .from("profiles")
    .select("id")
    .neq("id", admin.id);
  await sendPushTo(
    ((members ?? []) as { id: string }[]).map((m) => m.id),
    {
      title: t.push.announcementTitle,
      body: title.trim(),
      url: "/",
    },
  );

  revalidatePath("/admin/announcements");
  return { ok: true };
}

/** Creates an invite and returns the generated code for the admin to share. */
export async function createInvite(input: {
  role: "teacher" | "parent";
  classId: string | null;
  childId: string | null;
  fullName: string | null;
}): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_invite", {
    p_role: input.role,
    p_class_id: input.classId,
    p_child_id: input.childId,
    p_full_name: input.fullName,
  });
  if (error || !data) return { ok: false, error: error?.message ?? "failed" };

  revalidatePath("/admin", "layout");
  return { ok: true, code: data as string };
}
