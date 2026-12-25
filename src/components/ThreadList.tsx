import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate, toUlaanbaatar } from "@/lib/date";
import { EmptyState } from "@/components/EmptyState";

const t = getDictionary();

export type ThreadItem = {
  id: string;
  counterpartName: string; // the other person
  childName: string;
  lastMessageAt: string | null;
  unread: number;
};

/** Shared thread list used by both teacher and parent message pages. */
export function ThreadList({ threads }: { threads: ThreadItem[] }) {
  if (threads.length === 0) {
    return (
      <EmptyState icon="message" text={t.message.threadsEmpty} />
    );
  }

  return (
    <ul className="space-y-2">
      {threads.map((th) => (
        <li key={th.id}>
          <Link
            href={`/messages/${th.id}`}
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 hover:border-brand-400"
          >
            <div>
              <div className="font-semibold">{th.counterpartName}</div>
              <div className="text-sm text-stone-500">
                {t.message.about}: {th.childName}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              {th.lastMessageAt && (
                <span className="text-xs text-stone-400">
                  {formatRelativeDate(toUlaanbaatar(th.lastMessageAt).date)}
                </span>
              )}
              {th.unread > 0 && (
                <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">
                  {th.unread} {t.message.unreadSuffix}
                </span>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
