import { getDictionary } from "@/lib/i18n";
import { Icon } from "@/components/Icon";

const t = getDictionary();

/** A teacher's anonymized appreciation totals — closed months only. */
export function TeacherTips({
  totals,
}: {
  totals: { period: string; total: number }[];
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
      <div>
        <h2 className="font-semibold"><Icon name="heart" /> {t.teacherTips.title}</h2>
        <p className="mt-0.5 text-sm text-stone-500">{t.teacherTips.hint}</p>
      </div>

      {totals.length === 0 ? (
        <p className="text-sm text-stone-400">{t.teacherTips.none}</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {totals.map((row) => (
            <li
              key={row.period}
              className="flex items-center justify-between py-2"
            >
              <span className="text-sm text-stone-600">
                {row.period.replace("-", ".")}
              </span>
              <span className="font-semibold text-emerald-600">
                ₮{row.total.toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className="rounded-lg bg-stone-50 p-2 text-xs text-stone-500">
        {t.teacherTips.thisMonthHidden}
      </p>
    </section>
  );
}
