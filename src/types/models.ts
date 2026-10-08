/**
 * Hand-written domain types mirroring the Phase 1 schema.
 * Once the Supabase CLI is authenticated we can replace these with generated
 * types (`supabase gen types typescript`). Until then these give us safety.
 */
export type Role = "admin" | "teacher" | "parent";

export type KindergartenStatus = "trial" | "active" | "suspended";

export interface Kindergarten {
  id: string;
  name: string;
  status: KindergartenStatus;
  trial_ends_at: string | null;
  notes: string | null;
  tips_enabled: boolean;
  tip_qr_path: string | null;
  tip_note: string | null;
  created_at: string;
}

/** One anonymous parent→teacher tip declaration (school-pooled model). */
export interface Tip {
  id: string;
  kindergarten_id: string;
  teacher_id: string;
  parent_id: string;
  amount: number;
  period: string; // 'YYYY-MM'
  created_at: string;
}

/** Row returned by the platform_overview() RPC — aggregates only. */
export interface PlatformOverviewRow {
  id: string;
  name: string;
  status: KindergartenStatus;
  trial_ends_at: string | null;
  created_at: string;
  teacher_count: number;
  parent_count: number;
  child_count: number;
}

export interface Profile {
  id: string;
  kindergarten_id: string;
  role: Role;
  full_name: string;
  phone: string | null;
  created_at: string;
}

export interface Class {
  id: string;
  kindergarten_id: string;
  name: string;
  created_at: string;
}

export interface Child {
  id: string;
  kindergarten_id: string;
  class_id: string;
  full_name: string;
  photo_consent: boolean;
  birthday: string | null;
  allergies: string | null;
  medical_notes: string | null;
  emergency_phone: string | null;
  /** False once the child has left; keeps their history out of daily lists. */
  active: boolean;
  archived_at: string | null;
  created_at: string;
}

export interface KgEvent {
  id: string;
  kindergarten_id: string;
  title: string;
  body: string | null;
  event_date: string;
  created_by: string | null;
  created_at: string;
}

export interface MenuDay {
  id: string;
  kindergarten_id: string;
  menu_date: string;
  body: string;
  created_at: string;
}

export type AttendanceStatus = "present" | "absent";

export interface AttendanceRecord {
  id: string;
  kindergarten_id: string;
  class_id: string;
  child_id: string;
  date: string;
  status: AttendanceStatus;
  marked_by: string | null;
  marked_at: string;
}

export type AbsenceReason = "sick" | "family" | "travel" | "other";

/** A parent's heads-up that their child will not come on a given day (Чөлөө). */
export interface AbsenceNotice {
  id: string;
  kindergarten_id: string;
  child_id: string;
  date: string;
  reason: AbsenceReason;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export type ActivityType = "photo" | "meal" | "nap" | "note" | "incident";

/** One logged event for ONE child (multi-select posts fan out, one row each). */
export interface Activity {
  id: string;
  kindergarten_id: string;
  class_id: string;
  child_id: string;
  type: ActivityType;
  note: string | null;
  photo_paths: string[];
  template_id: string | null;
  template_label: string | null;
  batch_id: string;
  created_by: string | null;
  created_at: string;
}

export interface IncidentTemplate {
  id: string;
  kindergarten_id: string | null;
  label: string;
  sort_order: number;
  active: boolean;
}

export type NotificationType = "attendance_absent" | "incident";

export interface AppNotification {
  id: string;
  kindergarten_id: string;
  recipient_id: string;
  type: NotificationType;
  child_id: string | null;
  event_date: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface Announcement {
  id: string;
  kindergarten_id: string;
  title: string;
  body: string | null;
  created_by: string | null;
  created_at: string;
}

export interface MessageThread {
  id: string;
  kindergarten_id: string;
  teacher_id: string;
  parent_id: string;
  child_id: string;
  last_message_at: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  thread_id: string;
  kindergarten_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface Invite {
  id: string;
  kindergarten_id: string;
  code: string;
  role: "teacher" | "parent";
  class_id: string | null;
  child_id: string | null;
  full_name: string | null;
  max_uses: number;
  use_count: number;
  auto: boolean;
  used_at: string | null;
  expires_at: string | null;
  created_at: string;
}
