import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { CLASS_BUCKET, INCIDENT_BUCKET, thumbPath } from "@/lib/photos";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/EmptyState";
import { PhotoViewer } from "@/components/PhotoViewer";
import type { ActivityType } from "@/types/models";

const t = getDictionary();

// All of this parent's child(ren)'s photos in one grid, newest first.
export default async function GalleryPage() {
  const profile = await requireProfile();
  if (profile.role !== "parent") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const { data } = await supabase
    .from("activities")
    .select("id, type, photo_paths, created_at")
    .neq("photo_paths", "{}")
    .order("created_at", { ascending: false })
    .limit(80);

  const rows = (data ?? []) as {
    id: string;
    type: ActivityType;
    photo_paths: string[];
    created_at: string;
  }[];

  // Dedupe shared class photos (siblings produce identical paths).
  const seen = new Set<string>();
  const entries: { type: ActivityType; path: string }[] = [];
  for (const r of rows) {
    for (const p of r.photo_paths ?? []) {
      if (!seen.has(p)) {
        seen.add(p);
        entries.push({ type: r.type, path: p });
      }
    }
  }

  const urlCache = new Map<string, string | null>();
  async function sign(type: ActivityType, path: string) {
    if (urlCache.has(path)) return urlCache.get(path)!;
    const bucket = type === "incident" ? INCIDENT_BUCKET : CLASS_BUCKET;
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
    const url = data?.signedUrl ?? null;
    urlCache.set(path, url);
    return url;
  }

  const photos = (
    await Promise.all(
      entries.map(async (e) => {
        const [full, thumb] = await Promise.all([
          sign(e.type, e.path),
          sign(e.type, thumbPath(e.path)),
        ]);
        return full ? { full, thumb: thumb ?? full } : null;
      }),
    )
  ).filter((p): p is { full: string; thumb: string } => p !== null);

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.gallery.title} backHref="/parent" />
      <main className="mx-auto w-full max-w-md p-4 pb-24">
        {photos.length === 0 ? (
          <EmptyState emoji="🖼️" text={t.gallery.empty} />
        ) : (
          <div className="grid grid-cols-3 gap-1">
            {photos.map((p) => (
              <PhotoViewer
                key={p.full}
                photo={p}
                className="aspect-square w-full rounded-lg object-cover"
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
