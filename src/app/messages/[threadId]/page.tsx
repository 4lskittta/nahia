import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { Chat, type ChatMessage } from "./Chat";

const t = getDictionary();

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ threadId: string }>;
}) {
  const { threadId } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();

  // RLS: only a participant gets the thread back.
  const { data: thread } = await supabase
    .from("message_threads")
    .select(
      "id, teacher_id, parent_id, teacher:profiles!message_threads_teacher_id_fkey(full_name), parent:profiles!message_threads_parent_id_fkey(full_name), children(full_name)",
    )
    .eq("id", threadId)
    .maybeSingle();
  if (!thread) redirect(roleHome(profile.role));

  const th = thread as unknown as {
    id: string;
    teacher_id: string;
    parent_id: string;
    teacher: { full_name: string } | null;
    parent: { full_name: string } | null;
    children: { full_name: string } | null;
  };
  const counterpartName =
    profile.id === th.teacher_id
      ? (th.parent?.full_name ?? "")
      : (th.teacher?.full_name ?? "");

  // Opening the thread marks the other side's messages as read.
  await supabase.rpc("mark_thread_read", { p_thread_id: threadId });

  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("thread_id", threadId)
    .order("created_at")
    .limit(200);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-stone-200 bg-white px-4 py-3">
        <Link
          href={`${roleHome(profile.role)}/messages`}
          className="text-xl text-stone-500"
        >
          ←
        </Link>
        <div>
          <h1 className="text-base font-bold leading-tight">{counterpartName}</h1>
          <p className="text-xs text-stone-500">
            {t.message.about}: {th.children?.full_name ?? ""}
          </p>
        </div>
      </header>

      <Chat
        threadId={threadId}
        kindergartenId={profile.kindergarten_id}
        myId={profile.id}
        initialMessages={(messages ?? []) as ChatMessage[]}
      />
    </div>
  );
}
