import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { TIP_QR_BUCKET } from "@/lib/photos";
import { ulaanbaatarToday } from "@/lib/date";
import { Chat, type ChatMessage } from "./Chat";
import { TipButton } from "./TipButton";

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
  const isParent = profile.id === th.parent_id;
  const counterpartName = isParent
    ? (th.teacher?.full_name ?? "")
    : (th.parent?.full_name ?? "");

  // Appreciation: a parent may tip the teacher (anonymously, school-pooled) if
  // the kindergarten enabled it and set up a QR. Load QR + this month's own total.
  let tip: {
    qrUrl: string;
    note: string | null;
    declared: number;
  } | null = null;
  if (isParent) {
    const [{ data: kg }, { data: myTips }] = await Promise.all([
      supabase
        .from("kindergartens")
        .select("tips_enabled, tip_qr_path, tip_note")
        .eq("id", profile.kindergarten_id)
        .maybeSingle(),
      supabase
        .from("tips")
        .select("amount")
        .eq("teacher_id", th.teacher_id)
        .eq("period", ulaanbaatarToday().slice(0, 7)),
    ]);
    const k = kg as {
      tips_enabled: boolean;
      tip_qr_path: string | null;
      tip_note: string | null;
    } | null;
    if (k?.tips_enabled && k.tip_qr_path) {
      const { data } = await supabase.storage
        .from(TIP_QR_BUCKET)
        .createSignedUrl(k.tip_qr_path, 3600);
      if (data?.signedUrl) {
        const declared = ((myTips ?? []) as { amount: number }[]).reduce(
          (s, r) => s + r.amount,
          0,
        );
        tip = { qrUrl: data.signedUrl, note: k.tip_note, declared };
      }
    }
  }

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
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold leading-tight">
            {counterpartName}
          </h1>
          <p className="truncate text-xs text-stone-500">
            {t.message.about}: {th.children?.full_name ?? ""}
          </p>
        </div>
        {tip && (
          <TipButton
            teacherId={th.teacher_id}
            teacherName={counterpartName}
            qrUrl={tip.qrUrl}
            note={tip.note}
            declared={tip.declared}
          />
        )}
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
