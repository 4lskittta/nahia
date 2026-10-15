/**
 * Load a backup folder made by backup-db.mjs into a target project.
 *
 * The target must already have every migration in supabase/migrations/ applied
 * — the schema comes from git, the data comes from here.
 *
 * RUN:  npm run restore:db -- backups/db-<stamp>           (dry run)
 *       npm run restore:db -- backups/db-<stamp> --apply
 *
 * The target's rows are DELETED first. Point RESTORE_DB_URL at a scratch
 * project, or at the replacement project in a real recovery.
 */
import { readFile, access } from "node:fs/promises";
import path from "node:path";
import { ORDER, copyIn, count, psql } from "./lib/pg.mjs";
import { execFileSync } from "node:child_process";

const DST = process.env.RESTORE_DB_URL;
const args = process.argv.slice(2).filter((a) => a !== "--apply");
const apply = process.argv.includes("--apply");
const dir = args[0];

if (!DST || !dir) {
  console.error("Usage: npm run restore:db -- <backup folder> [--apply]");
  console.error("Needs RESTORE_DB_URL in .env.local (the TARGET project).");
  process.exit(1);
}
if (DST === process.env.SUPABASE_DB_URL) {
  console.error("RESTORE_DB_URL is the production database. Refusing.");
  process.exit(1);
}

const manifest = JSON.parse(await readFile(path.join(dir, "_manifest.json"), "utf8"));
console.log(`Backup taken ${manifest.takenAt}\n`);
console.log(`  ${"table".padEnd(30)} ${"in backup".padStart(10)} ${"in target".padStart(10)}`);
for (const q of ORDER) {
  const n = manifest.tables[q]?.rows ?? "—";
  console.log(`  ${q.padEnd(30)} ${String(n).padStart(10)} ${String(count(DST, q) ?? "—").padStart(10)}`);
}

if (!apply) {
  console.log("\nDry run. Re-run with --apply. The target's rows will be DELETED first.");
  process.exit(0);
}

console.log("\nClearing the target…");
for (const q of [...ORDER].reverse()) {
  try {
    execFileSync("psql", [DST, "-v", "ON_ERROR_STOP=1",
      "-c", "set session_replication_role = replica", "-c", `delete from ${q}`],
      { encoding: "utf8", timeout: 300000, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    console.error(`  ✗ ${q}: ${String(e.stderr || e.message).split("\n")[0]}`);
  }
}

console.log("\nLoading…");
let failures = 0;
for (const q of ORDER) {
  const [schema, table] = q.split(".");
  const file = path.join(dir, `${schema}.${table}.tsv`);
  const expected = manifest.tables[q]?.rows ?? null;
  try {
    await access(file);
    const cols = manifest.tables[q]?.columns ?? [];
    if (cols.length === 0) throw new Error("no columns in manifest");
    copyIn(DST, q, cols.map((c) => `"${c}"`).join(", "), path.resolve(file));
    const after = count(DST, q);
    const ok = after === expected;
    if (!ok) failures++;
    console.log(`  ${ok ? "✓" : "✗"} ${q.padEnd(30)} ${after}/${expected}`);
  } catch (e) {
    failures++;
    console.error(`  ✗ ${q.padEnd(30)} ${String(e.stderr || e.message).split("\n").slice(-2).join(" ").trim()}`);
  }
}

console.log(
  failures === 0
    ? "\n✅ Every table matched the backup. Open the app against it and log in."
    : `\n❌ ${failures} table(s) failed — do not trust this restore.`,
);
process.exit(failures === 0 ? 0 : 1);
