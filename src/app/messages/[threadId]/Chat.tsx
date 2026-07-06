"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary();

export type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

// Realtime delivers new messages instantly; this is only a safety net in case
// the websocket drops silently.
const FALLBACK_POLL_MS = 30000;

export function Chat({
  threadId,
  kindergartenId,
  myId,
  initialMessages,
}: {
  threadId: string;
  kindergartenId: string;
  myId: string;
  initialMessages: ChatMessage[];
}) {
  const router = useRouter();
  const bottomRef = useRef<HTMLDivElement>(null);
  // Optimistically-sent messages not yet present in the server props.
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  // Merge server messages + optimistic ones (dedupe by id).
  const seen = new Set(initialMessages.map((m) => m.id));
  const messages = [...initialMessages, ...pending.filter((m) => !seen.has(m.id))];

  // Realtime: append INSERTs on this thread the moment they land. RLS applies —
  // Supabase only delivers rows this user is allowed to SELECT.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`thread-${threadId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `thread_id=eq.${threadId}`,
        },
        (payload) => {
          const m = payload.new as ChatMessage;
          setPending((p) => (p.some((x) => x.id === m.id) ? p : [...p, m]));
          // The thread is open, so incoming messages are read immediately.
          if (m.sender_id !== myId) {
            supabase.rpc("mark_thread_read", { p_thread_id: threadId });
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [threadId, myId]);

  // Slow fallback poll in case the websocket silently drops.
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), FALLBACK_POLL_MS);
    return () => clearInterval(timer);
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);

    const supabase = createClient();
    const { data, error } = await supabase
      .from("messages")
      .insert({
        thread_id: threadId,
        kindergarten_id: kindergartenId,
        sender_id: myId,
        body,
      })
      .select("id, sender_id, body, created_at")
      .single();

    setBusy(false);
    if (!error && data) {
      setPending((p) => [...p, data as ChatMessage]);
      setDraft("");
      router.refresh();
    }
  }

  return (
    <>
      <main className="mx-auto w-full max-w-md flex-1 space-y-2 p-4 pb-24">
        {messages.length === 0 && (
          <p className="py-10 text-center text-stone-400">
            {t.message.noMessages}
          </p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === myId;
          return (
            <div
              key={m.id}
              className={["flex", mine ? "justify-end" : "justify-start"].join(" ")}
            >
              <div
                className={[
                  "max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-base",
                  mine
                    ? "rounded-br-md bg-brand-500 text-white"
                    : "rounded-bl-md bg-stone-200 text-stone-900",
                ].join(" ")}
              >
                {m.body}
                <div
                  className={[
                    "mt-0.5 text-right text-[10px]",
                    mine ? "text-brand-100" : "text-stone-500",
                  ].join(" ")}
                >
                  {m.created_at.slice(11, 16)}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </main>

      {/* Composer pinned to the bottom */}
      <form
        onSubmit={send}
        className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-white p-3"
      >
        <div className="mx-auto flex w-full max-w-md items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.message.placeholder}
            maxLength={2000}
            className="h-11 flex-1 rounded-full border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-500"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="h-11 rounded-full bg-brand-500 px-5 font-semibold text-white disabled:opacity-50"
          >
            {t.common.send}
          </button>
        </div>
      </form>
    </>
  );
}
