/**
 * Shared pieces for the psql-based backup and restore.
 *
 * psql is used rather than pg_dump because pg_dump refuses to work against a
 * server newer than itself, and Supabase upgrades Postgres on its own schedule.
 */
import { execFileSync } from "node:child_process";

/** Parent tables before child tables, so foreign keys resolve on load. */
export const TABLES = [
  "kindergartens",
  "platform_admins",
  "director_invites",
  "profiles",
  "classes",
  "children",
  "parent_child_links",
  "teacher_class_assignments",
  "invites",
  "attendance_records",
  "absence_notices",
  "incident_templates",
  "activities",
  "notifications",
  "read_receipts",
  "message_threads",
  "messages",
  "announcements",
  "events",
  "event_rsvps",
  "menus",
  "tips",
  "push_subscriptions",
];

/** auth.users first: profiles reference it, and without it nobody can log in. */
export const ORDER = ["auth.users", ...TABLES.map((t) => `public.${t}`)];

/** The pooler drops a connection now and then; one hiccup must not void a backup. */
function withRetry(fn, attempts = 3) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      return fn();
    } catch (e) {
      last = e;
      // Retry only on transport failures, never on a real SQL error.
      const msg = String(e.stderr || e.message || "");
      if (!/ETIMEDOUT|ECONNRESET|EPIPE|server closed|timeout/i.test(msg)) throw e;
    }
  }
  throw last;
}

export function psql(url, sql) {
  return withRetry(() =>
    execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-tAc", sql], {
      encoding: "utf8",
      timeout: 600000,
      stdio: ["ignore", "pipe", "pipe"],
    }),
  ).trim();
}

export function count(url, qualified) {
  try {
    return Number(psql(url, `select count(*) from ${qualified}`));
  } catch {
    return null;
  }
}

/**
 * A table's real columns, excluding generated ones.
 *
 * Supabase's auth.users has a generated column (confirmed_at) and COPY rejects
 * the whole table if one is named — the failure that made the first rehearsal
 * lose every account.
 */
export function columnsOf(url, schema, table) {
  return psql(
    url,
    `select column_name from information_schema.columns
      where table_schema='${schema}' and table_name='${table}'
        and is_generated = 'NEVER'
      order by ordinal_position`,
  )
    .split("\n")
    .filter(Boolean);
}

export function copyOut(url, qualified, list, file) {
  withRetry(() =>
    execFileSync(
      "psql",
      [url, "-v", "ON_ERROR_STOP=1", "-c", `\\copy (select ${list} from ${qualified}) to '${file}'`],
      { encoding: "utf8", timeout: 600000, stdio: ["ignore", "pipe", "pipe"] },
    ),
  );
}

/**
 * Load with triggers and FK checks deferred.
 *
 * A restore is not ordinary writing: absence_notices' no-backdating trigger is
 * right for a parent and wrong for a restore, where it would refuse exactly the
 * history it exists to protect. Both -c flags share one session.
 */
export function copyIn(url, qualified, list, file) {
  withRetry(() =>
    execFileSync(
      "psql",
      [url, "-v", "ON_ERROR_STOP=1",
        "-c", "set session_replication_role = replica",
        "-c", `\\copy ${qualified} (${list}) from '${file}'`],
      { encoding: "utf8", timeout: 600000, stdio: ["ignore", "pipe", "pipe"] },
    ),
  );
}
