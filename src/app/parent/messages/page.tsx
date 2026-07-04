import Link from "next/link";
import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/Button";
import { ThreadList, type ThreadItem } from "@/components/ThreadList";

const t = getDictionary();

export default async function ParentMessages() {
  const profile = await requireProfile();
  if (profile.role !== "parent") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const [{ data: threads }, { data: unread }] = await Promise.all([
    supabase
      .from("message_threads")
      .select(
        "id, last_message_at, teacher:profiles!message_threads_teacher_id_fkey(full_name), children(full_name)",
      )
      .order("last_message_at", { ascending: false, nullsFirst: false }),
    supabase
      .from("messages")
      .select("thread_id")
      .is("read_at", null)
      .neq("sender_id", profile.id),
  ]);

  const unreadByThread = new Map<string, number>();
  for (const m of (unread ?? []) as { thread_id: string }[]) {
    unreadByThread.set(m.thread_id, (unreadByThread.get(m.thread_id) ?? 0) + 1);
  }

  const items: ThreadItem[] = ((threads ?? []) as unknown as {
    id: string;
    last_message_at: string | null;
    teacher: { full_name: string } | null;
    children: { full_name: string } | null;
  }[]).map((th) => ({
    id: th.id,
    counterpartName: th.teacher?.full_name ?? "",
    childName: th.children?.full_name ?? "",
    lastMessageAt: th.last_message_at,
    unread: unreadByThread.get(th.id) ?? 0,
  }));

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.message.title} subtitle={profile.full_name} />
      <main className="mx-auto w-full max-w-md space-y-4 p-4 pb-24">
        <Link href="/parent/messages/new" className="block">
          <Button className="w-full" size="lg">
            {t.message.newThread}
          </Button>
        </Link>
        <ThreadList threads={items} />
      </main>
    </div>
  );
}
