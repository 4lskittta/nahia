import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";

// Class-scoped bucket for routine activity photos (bucket id kept from the
// earlier digest era — renaming a bucket would orphan its policies).
export const CLASS_BUCKET = "digest-photos";
// Child-scoped bucket for incident photos (stricter access).
export const INCIDENT_BUCKET = "incident-photos";
// Teacher-scoped bucket for personal payment QR images.
export const PAYMENT_QR_BUCKET = "payment-qr";

// Compress hard before upload — parents are on slow connections and we pay for
// storage. Target ~1MB and 1280px max edge, which is plenty for phone viewing.
const COMPRESSION_OPTIONS = {
  maxSizeMB: 1,
  maxWidthOrHeight: 1280,
  useWebWorker: true,
};

// Tiny thumbnail (~a few KB) uploaded alongside every photo: feeds/timelines
// load thumbs; the full image only downloads when a photo is tapped.
const THUMB_OPTIONS = {
  maxSizeMB: 0.06,
  maxWidthOrHeight: 320,
  useWebWorker: true,
};

export async function compressImage(file: File): Promise<File> {
  return imageCompression(file, COMPRESSION_OPTIONS);
}

/** Storage path of the thumbnail that accompanies a full photo. */
export function thumbPath(path: string): string {
  return path.replace(/\.jpg$/, "-thumb.jpg");
}

async function uploadWithThumb(
  supabase: SupabaseClient,
  bucket: string,
  path: string,
  file: File,
): Promise<string> {
  const [full, thumb] = await Promise.all([
    imageCompression(file, COMPRESSION_OPTIONS),
    imageCompression(file, THUMB_OPTIONS),
  ]);

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, full, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;

  // Thumb failure is non-fatal — viewers fall back to the full image.
  await supabase.storage
    .from(bucket)
    .upload(thumbPath(path), thumb, { contentType: "image/jpeg", upsert: true });

  return path;
}

/**
 * Compress + upload a routine activity photo. Path starts with the class_id so
 * the class bucket's RLS (teacher writes, class parents read) can authorize it.
 */
export async function uploadActivityPhoto(
  supabase: SupabaseClient,
  classId: string,
  file: File,
): Promise<string> {
  const path = `${classId}/activity-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
  return uploadWithThumb(supabase, CLASS_BUCKET, path, file);
}

/**
 * Compress + upload an incident photo for ONE child. Path starts with the
 * child_id — only that child's teacher/admin/parents can ever read it.
 */
export async function uploadIncidentPhoto(
  supabase: SupabaseClient,
  childId: string,
  file: File,
): Promise<string> {
  const path = `${childId}/incident-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
  return uploadWithThumb(supabase, INCIDENT_BUCKET, path, file);
}

/**
 * Upload a teacher's payment QR. Lighter compression than photos so the QR
 * stays crisp and scannable. Stable path so replacing overwrites the old one.
 */
export async function uploadPaymentQr(
  supabase: SupabaseClient,
  teacherId: string,
  file: File,
): Promise<string> {
  const compressed = await imageCompression(file, {
    maxSizeMB: 0.4,
    maxWidthOrHeight: 1000,
    useWebWorker: true,
  });
  const path = `${teacherId}/qr.jpg`;
  const { error } = await supabase.storage
    .from(PAYMENT_QR_BUCKET)
    .upload(path, compressed, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return path;
}
