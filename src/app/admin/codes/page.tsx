import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { CopyAllButton } from "./CopyAllButton";
import { Icon } from "@/components/Icon";

const t = getDictionary();

// Every child has a standing parent code (auto-created). This is the table the
// director shares — per class, one tap to copy, paste into the group chat.
export default async function ParentCodesPage() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const [{ data: classes }, { data: children }, { data: invites }] =
    await Promise.all([
      supabase.from("classes").select("id, name").order("name"),
      supabase
        .from("children")
        .select("id, full_name, class_id")
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("invites")
        .select("child_id, code, use_count, max_uses, expires_at, created_at")
        .eq("auto", true)
        .eq("role", "parent")
        .order("created_at", { ascending: false }),
    ]);

  const classList = (classes ?? []) as { id: string; name: string }[];
  const childList = (children ?? []) as {
    id: string;
    full_name: string;
    class_id: string;
  }[];

  // Latest auto code per child.
  const codeByChild = new Map<
    string,
    { code: string; exhausted: boolean; expired: boolean }
  >();
  for (const inv of (invites ?? []) as {
    child_id: string;
    code: string;
    use_count: number;
    max_uses: number;
    expires_at: string | null;
  }[]) {
    if (codeByChild.has(inv.child_id)) continue;
    codeByChild.set(inv.child_id, {
      code: inv.code,
      exhausted: inv.use_count >= inv.max_uses,
      expired: inv.expires_at !== null && new Date(inv.expires_at) < new Date(),
    });
  }

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.admin.codesTable} backHref="/admin" />
      <main className="mx-auto w-full max-w-md space-y-6 p-4 pb-24">
        <p className="rounded-xl bg-brand-50 p-3 text-sm text-stone-700">
          <Icon name="info" /> {t.admin.codesHint}
        </p>

        {classList.length === 0 ? (
          <EmptyState icon="class" text={t.admin.noClasses} />
        ) : (
          classList.map((cls) => {
            const kids = childList.filter((c) => c.class_id === cls.id);
            const lines = kids
              .map((c) => ({ name: c.full_name, entry: codeByChild.get(c.id) }))
              .filter(
                (l): l is { name: string; entry: NonNullable<typeof l.entry> } =>
                  !!l.entry,
              );
            return (
              <section key={cls.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-stone-500">
                    {cls.name}
                  </h2>
                  {lines.length > 0 && (
                    <CopyAllButton
                      className={cls.name}
                      lines={lines
                        .filter((l) => !l.entry.exhausted && !l.entry.expired)
                        .map((l) => ({ name: l.name, code: l.entry.code }))}
                    />
                  )}
                </div>
                {kids.length === 0 ? (
                  <p className="text-sm text-stone-400">{t.admin.noChildren}</p>
                ) : (
                  <ul className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
                    {kids.map((c) => {
                      const entry = codeByChild.get(c.id);
                      return (
                        <li
                          key={c.id}
                          className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5 last:border-b-0"
                        >
                          <span className="min-w-0 truncate text-sm font-medium">
                            {c.full_name}
                          </span>
                          {entry ? (
                            entry.exhausted ? (
                              <span className="text-xs font-semibold text-emerald-600">
                                ✓ {t.admin.codeUsedUp}
                              </span>
                            ) : entry.expired ? (
                              <span className="text-xs text-stone-400">
                                {t.admin.codeExpired}
                              </span>
                            ) : (
                              <span className="font-mono text-sm tracking-widest text-stone-700">
                                {entry.code}
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-stone-400">—</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })
        )}
      </main>
    </div>
  );
}
