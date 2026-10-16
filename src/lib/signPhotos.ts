import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CLASS_BUCKET, INCIDENT_BUCKET, thumbPath } from "@/lib/photos";
import type { ActivityType } from "@/types/models";

export type SignedPhoto = { thumb: string; full: string };

/**
 * Sign every photo on a page in two requests instead of one per image.
 *
 * Each timeline row can carry five photos, and each photo needs two URLs (the
 * thumbnail shown in the feed and the full image behind it). Signing them one
 * at a time meant a parent's home screen could fire hundreds of separate calls
 * to Supabase storage before the page could render — by far the slowest thing
 * in the app. createSignedUrls takes the whole list at once, so a bucket costs
 * one round trip no matter how many photos are on the page.
 */
export async function signPhotoPaths(
  supabase: SupabaseClient,
  entries: { type: ActivityType; path: string }[],
): Promise<Map<string, string>> {
  const byBucket = new Map<string, Set<string>>();
  for (const { type, path } of entries) {
    const bucket = type === "incident" ? INCIDENT_BUCKET : CLASS_BUCKET;
    const set = byBucket.get(bucket) ?? new Set<string>();
    // Both the full image and its thumbnail, deduped across siblings sharing
    // the same class photo.
    set.add(path);
    set.add(thumbPath(path));
    byBucket.set(bucket, set);
  }

  const urls = new Map<string, string>();
  await Promise.all(
    [...byBucket].map(async ([bucket, paths]) => {
      if (paths.size === 0) return;
      const { data } = await supabase.storage
        .from(bucket)
        .createSignedUrls([...paths], 3600);
      for (const row of data ?? []) {
        if (row.signedUrl && row.path) urls.set(row.path, row.signedUrl);
      }
    }),
  );
  return urls;
}

/** The feed shows the thumb; older photos predate thumbs and fall back. */
export function pickPair(
  urls: Map<string, string>,
  path: string,
): SignedPhoto | null {
  const full = urls.get(path);
  if (!full) return null;
  return { thumb: urls.get(thumbPath(path)) ?? full, full };
}
