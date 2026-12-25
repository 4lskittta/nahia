"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";
import { Icon } from "@/components/Icon";

const t = getDictionary();

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function subscribe(profileId: string, kindergartenId: string) {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    ),
  });
  const json = sub.toJSON() as {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };
  await createClient().from("push_subscriptions").upsert(
    {
      profile_id: profileId,
      kindergarten_id: kindergartenId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    { onConflict: "endpoint" },
  );
}

/** Browser-only state, read through useSyncExternalStore so SSR renders nothing. */
function shouldPrompt() {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    Notification.permission === "default" &&
    localStorage.getItem("push-dismissed") !== "1"
  );
}
const noopSubscribe = () => () => {};

/**
 * Registers the service worker; if permission was already granted, silently
 * keeps the subscription synced. Otherwise shows a small "turn on
 * notifications" card until the user enables or dismisses it.
 */
export function PushManager({
  profileId,
  kindergartenId,
}: {
  profileId: string;
  kindergartenId: string;
}) {
  const canPrompt = useSyncExternalStore(
    noopSubscribe,
    shouldPrompt,
    () => false,
  );
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    navigator.serviceWorker.register("/sw.js");

    if (Notification.permission === "granted") {
      subscribe(profileId, kindergartenId).catch(() => {});
    }
  }, [profileId, kindergartenId]);

  if (!canPrompt || closed) return null;

  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3">
      <Icon name="bell" className="size-6 text-brand-600" />
      <p className="min-w-0 flex-1 text-sm text-stone-700">{t.push.prompt}</p>
      <div className="flex shrink-0 flex-col gap-1">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const perm = await Notification.requestPermission();
              if (perm === "granted") {
                await subscribe(profileId, kindergartenId);
              }
            } finally {
              setClosed(true);
              setBusy(false);
            }
          }}
          className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white"
        >
          {t.push.enable}
        </button>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem("push-dismissed", "1");
            setClosed(true);
          }}
          className="text-xs text-stone-400 underline"
        >
          {t.push.later}
        </button>
      </div>
    </div>
  );
}
