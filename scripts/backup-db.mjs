/**
 * The real backup: every table AND auth.users, to files on disk.
 *
 * This is the one that can bring the system back. scripts/backup.mjs (JSON)
 * cannot: it has no auth.users, and profiles.id references those ids, so a
 * restore from it loads no profiles and nobody can log in.
 *
 * Uses psql COPY rather than pg_dump, which refuses to dump a server newer than
 * itself — Supabase runs Postgres 17 and Ubuntu 24.04 ships client 16.
 *
 * SETUP: SUPABASE_DB_URL in .env.local — the Session pooler URI from the
 * project's Connect button.
 *
 * RUN:  npm run backup:db
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ORDER, columnsOf, copyOut, count } from "./lib/pg.mjs";

const SRC = process.env.SUPABASE_DB_URL;
if (!SRC) {
  console.error(
    "Missing SUPABASE_DB_URL in .env.local.\n" +
      "Project page -> Connect -> Session pooler -> URI (replace [YOUR-PASSWORD]).",
  );
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.join("backups", `db-${stamp}`);
await mkdir(outDir, { recursive: true });

console.log(`Backing up to ${outDir}\n`);

const manifest = { takenAt: new Date().toISOString(), tables: {} };
let failures = 0;

for (const qualified of ORDER) {
  const [schema, table] = qualified.split(".");
  const file = path.join(outDir, `${schema}.${table}.tsv`);
  try {
    const cols = columnsOf(SRC, schema, table);
    if (cols.length === 0) throw new Error("no columns");
    const list = cols.map((c) => `"${c}"`).join(", ");
    copyOut(SRC, qualified, list, file);
    const n = count(SRC, qualified);
    manifest.tables[qualified] = { rows: n, columns: cols };
    console.log(`  ✓ ${qualified.padEnd(30)} ${n} rows`);
  } catch (e) {
    failures++;
    manifest.tables[qualified] = { error: String(e.stderr || e.message).split("\n")[0] };
    console.error(`  ✗ ${qualified.padEnd(30)} ${manifest.tables[qualified].error}`);
  }
}

await writeFile(path.join(outDir, "_manifest.json"), JSON.stringify(manifest, null, 2));

console.log(
  failures === 0
    ? `\n✅ ${outDir}\n` +
        "   Restore with: npm run restore:db -- " + outDir + "\n" +
        "   Photos are separate: npm run backup -- --photos"
    : `\n❌ ${failures} table(s) failed — this is NOT a usable backup.`,
);
process.exit(failures === 0 ? 0 : 1);
