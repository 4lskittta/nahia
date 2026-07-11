import "server-only";
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  /** Same tag replaces an earlier notification instead of stacking. */
  tag?: string;
};

let configured = false;
function ensureConfigured() {
  if (configured) return false;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return true; // push not configured — no-op
  webpush.setVapidDetails("mailto:4lskitta@gmail.com", pub, priv);
  configured = true;
  return false;
}

/**
 * Send a push to every device of the given profiles. Fire-and-forget:
 * failures never break the user action that triggered them; dead
 * subscriptions (410/404) are pruned.
 */
export async function sendPushTo(
  profileIds: string[],
  payload: PushPayload,
): Promise<void> {
  try {
    if (profileIds.length === 0 || ensureConfigured()) return;

    const admin = createAdminClient();
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("profile_id", profileIds);
    if (!subs || subs.length === 0) return;

    const body = JSON.stringify(payload);
    const dead: string[] = [];

    await Promise.all(
      (subs as { id: string; endpoint: string; p256dh: string; auth: string }[]).map(
        async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              body,
            );
          } catch (err) {
            const code = (err as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) dead.push(s.id);
          }
        },
      ),
    );

    if (dead.length > 0) {
      await admin.from("push_subscriptions").delete().in("id", dead);
    }
  } catch {
    // Never let push failures surface to the user action.
  }
}
