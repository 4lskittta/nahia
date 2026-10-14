/**
 * Postgres-level backup — the one that can actually bring the system back.
 *
 * scripts/backup.mjs exports rows as JSON, which is readable and portable but
 * CANNOT restore logins: auth.users (emails, password hashes) is not in it, and
 * profiles.id references those ids, which the admin API cannot recreate. This
 * dump includes the auth schema, so a restore keeps every account working.
 *
 * SETUP (once):
 *   sudo apt install postgresql-client
 *   Supabase Dashboard -> Settings -> Database -> Connection string -> URI
 *   Add it to .env.local as:  SUPABASE_DB_URL=postgresql://postgres:...
 *
 * RUN:  node --env-file=.env.local scripts/backup-sql.mjs
 */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const DB_URL = process.env.SUPABASE_DB_URL;
if (!DB_URL) {
  console.error(
    "Missing SUPABASE_DB_URL in .env.local.\n" +
      "Supabase Dashboard -> Settings -> Database -> Connection string (URI).",
  );
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.join("backups", `sql-${stamp}`);
await mkdir(outDir, { recursive: true });
const outFile = path.join(outDir, "data.sql");

// --data-only: the schema comes from supabase/migrations/, which is in git.
// --inserts --on-conflict-do-nothing: a restore target that already ran the
//   migrations has seeded rows (incident_templates); plain COPY would collide.
// --schema auth: the reason this script exists.
const args = [
  DB_URL,
  "--data-only",
  "--inserts",
  "--on-conflict-do-nothing",
  "--schema=public",
  "--schema=auth",
  "--no-owner",
  "--no-privileges",
  "-f",
  outFile,
];

console.log(`Dumping public + auth to ${outFile} …`);
const proc = spawn("pg_dump", args, { stdio: ["ignore", "inherit", "inherit"] });

proc.on("error", (err) => {
  if (err.code === "ENOENT") {
    console.error("\npg_dump not found. Install it:  sudo apt install postgresql-client");
  } else {
    console.error(err.message);
  }
  process.exit(1);
});

proc.on("close", (code) => {
  if (code !== 0) {
    console.error(`\n❌ pg_dump exited ${code} — this is NOT a usable backup.`);
    process.exit(1);
  }
  console.log(
    `\n✅ ${outFile}\n` +
      "   Restore into a project that has already run the migrations:\n" +
      `   psql "$RESTORE_DB_URL" -f ${outFile}`,
  );
});
