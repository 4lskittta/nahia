/**
 * Copy a whole project into another one, using psql only.
 *
 * WHY NOT pg_dump: it refuses to dump a server newer than itself, and Supabase
 * runs Postgres 17 while Ubuntu 24.04 ships client 16. psql has no such check,
 * so COPY works across the version gap and keeps working when Supabase upgrades.
 *
 * It copies auth.users too — that is the whole point. The JSON export leaves it
 * out, so a restore from JSON loads no profiles and nobody can log in.
 *
 * SETUP: SUPABASE_DB_URL (source) and RESTORE_DB_URL (target) in .env.local,
 * both the **Session pooler** URI. The target must already have every migration
 * in supabase/migrations/ applied.
 *
 * RUN:  node --env-file=.env.local scripts/restore-rehearsal.mjs          (dry run)
 *       node --env-file=.env.local scripts/restore-rehearsal.mjs --apply
 *
 * The target is wiped first, so point it ONLY at a scratch project.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SRC = process.env.SUPABASE_DB_URL;
const DST = process.env.RESTORE_DB_URL;
const apply = process.argv.includes("--apply");

if (!SRC || !DST) {
  console.error("Need SUPABASE_DB_URL and RESTORE_DB_URL in .env.local.");
  process.exit(1);
}
if (SRC === DST) {
  console.error("Source and target are the same database. Refusing.");
  process.exit(1);
}

/** Parent tables before child tables, so foreign keys resolve on load. */
const TABLES = [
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

function psql(url, sql) {
  return execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-tAc", sql], {
    encoding: "utf8",
    timeout: 300000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function count(url, qualified) {
  try {
    return Number(psql(url, `select count(*) from ${qualified}`));
  } catch {
    return null;
  }
}

/**
 * Columns both sides share, minus generated ones.
 *
 * Supabase's auth.users has generated columns (confirmed_at); COPY rejects the
 * whole table if one is named, which is what made every profile-dependent table
 * fail on the first run.
 */
function commonColumns(table, schema) {
  const q = `select column_name from information_schema.columns
             where table_schema='${schema}' and table_name='${table}'
               and is_generated = 'NEVER'
             order by ordinal_position`;
  const src = psql(SRC, q).split("\n").filter(Boolean);
  const dst = new Set(psql(DST, q).split("\n").filter(Boolean));
  return src.filter((c) => dst.has(c));
}

/**
 * Load with triggers and FK checks deferred.
 *
 * Restoring is not ordinary writing: absence_notices' no-backdating trigger
 * (migration 0015) correctly refuses a historical row, and would veto its own
 * history coming back. Both -c flags share one session, which is what makes the
 * setting apply to the copy.
 */
function loadInto(url, target, list, file) {
  execFileSync(
    "psql",
    [url, "-v", "ON_ERROR_STOP=1",
      "-c", "set session_replication_role = replica",
      "-c", `\\copy ${target} (${list}) from '${file}'`],
    { encoding: "utf8", timeout: 300000, stdio: ["ignore", "pipe", "pipe"] },
  );
}

console.log("Source and target row counts\n");
console.log(`  ${"table".padEnd(28)} ${"source".padStart(8)} ${"target".padStart(8)}`);
const plan = [];
for (const t of [...TABLES.map((t) => `public.${t}`), "auth.users"]) {
  const s = count(SRC, t);
  const d = count(DST, t);
  console.log(`  ${t.padEnd(28)} ${String(s ?? "—").padStart(8)} ${String(d ?? "—").padStart(8)}`);
  plan.push({ t, s, d });
}

if (!apply) {
  console.log("\nDry run — nothing copied. Re-run with --apply.");
  console.log("The target's rows will be DELETED first, so point it at a scratch project only.");
  process.exit(0);
}

const work = mkdtempSync(path.join(tmpdir(), "nahia-restore-"));
console.log(`\nStaging in ${work}\n`);

// auth.users first: profiles reference it.
const ORDER = ["auth.users", ...TABLES.map((t) => `public.${t}`)];

console.log("Clearing the target…");
for (const q of [...ORDER].reverse()) {
  try {
    execFileSync(
      "psql",
      [DST, "-v", "ON_ERROR_STOP=1",
        "-c", "set session_replication_role = replica",
        "-c", `delete from ${q}`],
      { encoding: "utf8", timeout: 300000, stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (e) {
    console.error(`  ✗ ${q}: ${String(e.stderr || e.message).split("\n")[0]}`);
  }
}

console.log("\nCopying…");
let failures = 0;
for (const q of ORDER) {
  const [schema, table] = q.split(".");
  const file = path.join(work, `${schema}.${table}.tsv`);
  try {
    const cols = commonColumns(table, schema);
    if (cols.length === 0) throw new Error("no shared columns");
    const list = cols.map((c) => `"${c}"`).join(", ");

    // Default COPY text format round-trips NULLs as \N, unlike CSV.
    execFileSync("psql", [SRC, "-v", "ON_ERROR_STOP=1", "-c",
      `\\copy (select ${list} from ${q}) to '${file}'`],
      { encoding: "utf8", timeout: 300000, stdio: ["ignore", "pipe", "pipe"] });
    loadInto(DST, q, list, file);

    const after = count(DST, q);
    const before = plan.find((p) => p.t === q)?.s ?? null;
    const ok = after === before;
    if (!ok) failures++;
    console.log(`  ${ok ? "✓" : "✗"} ${q.padEnd(28)} ${after}/${before}`);
  } catch (e) {
    failures++;
    console.error(`  ✗ ${q.padEnd(28)} ${String(e.stderr || e.message).split("\n").slice(-2).join(" ").trim()}`);
  }
}

console.log(
  failures === 0
    ? "\n✅ Every table matched the source. Now open the app against the restored project and log in."
    : `\n❌ ${failures} table(s) did not copy cleanly — read the errors above before trusting this.`,
);
process.exit(failures === 0 ? 0 : 1);
