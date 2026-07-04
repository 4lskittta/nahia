import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate } from "@/lib/date";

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
      <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
        {t.message.threadsEmpty}
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {threads.map((th) => (
        <li key={th.id}>
          <Link
            href={`/messages/${th.id}`}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 hover:border-sky-400"
          >
            <div>
              <div className="font-semibold">{th.counterpartName}</div>
              <div className="text-sm text-slate-500">
                {t.message.about}: {th.childName}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              {th.lastMessageAt && (
                <span className="text-xs text-slate-400">
                  {formatRelativeDate(th.lastMessageAt.slice(0, 10))}
                </span>
              )}
              {th.unread > 0 && (
                <span className="rounded-full bg-sky-500 px-2 py-0.5 text-xs font-bold text-white">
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
