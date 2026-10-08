/**
 * Full backup of the hosted Supabase project: every table as JSON, plus an
 * inventory (optionally the files) of every storage bucket.
 *
 * Supabase's free tier has no point-in-time recovery, so once a real
 * kindergarten's year of attendance and photos lives in the project, this is
 * the only thing standing between a bad day and a business-ending one.
 *
 * RUN:   node --env-file=.env.local scripts/backup.mjs
 *        node --env-file=.env.local scripts/backup.mjs --photos   (also downloads images)
 *
 * Output: backups/<timestamp>/  — git-ignored, because it contains children's
 * names and photographs. Keep it somewhere private and encrypted.
 */
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !SERVICE) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const withPhotos = process.argv.includes("--photos");
const PAGE = 1000;

// Restore order matters: parents before children, so foreign keys resolve.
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

const BUCKETS = ["digest-photos", "incident-photos", "tip-qr"];

const db = createClient(URL, SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.join("backups", stamp);
await mkdir(outDir, { recursive: true });

let failed = 0;
const summary = {};

/** Read a whole table in pages — a year of attendance exceeds one request. */
async function dumpTable(table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from(table)
      .select("*")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  await writeFile(
    path.join(outDir, `${table}.json`),
    JSON.stringify(rows, null, 2),
  );
  return rows.length;
}

console.log(`Backing up to ${outDir}\n`);

for (const table of TABLES) {
  try {
    const n = await dumpTable(table);
    summary[table] = n;
    console.log(`  ✓ ${table.padEnd(28)} ${n} rows`);
  } catch (e) {
    failed++;
    summary[table] = `ERROR: ${e.message}`;
    console.error(`  ✗ ${table.padEnd(28)} ${e.message}`);
  }
}

/** Storage is listed per folder; buckets here are one level of folders deep. */
async function listBucket(bucket) {
  const files = [];
  const { data: folders, error } = await db.storage.from(bucket).list("", {
    limit: 1000,
  });
  if (error) throw new Error(error.message);

  for (const folder of folders ?? []) {
    // A row with no id is a folder; a row with an id is a file at the root.
    if (folder.id) {
      files.push(folder.name);
      continue;
    }
    const { data: inner } = await db.storage
      .from(bucket)
      .list(folder.name, { limit: 1000 });
    for (const entry of inner ?? []) {
      if (entry.id) {
        files.push(`${folder.name}/${entry.name}`);
        continue;
      }
      const { data: deeper } = await db.storage
        .from(bucket)
        .list(`${folder.name}/${entry.name}`, { limit: 1000 });
      for (const f of deeper ?? []) {
        files.push(`${folder.name}/${entry.name}/${f.name}`);
      }
    }
  }
  return files;
}

console.log("");
for (const bucket of BUCKETS) {
  try {
    const files = await listBucket(bucket);
    await writeFile(
      path.join(outDir, `storage.${bucket}.json`),
      JSON.stringify(files, null, 2),
    );
    summary[`storage:${bucket}`] = files.length;
    console.log(`  ✓ ${bucket.padEnd(28)} ${files.length} files listed`);

    if (withPhotos) {
      for (const file of files) {
        const { data, error } = await db.storage.from(bucket).download(file);
        if (error) continue;
        const dest = path.join(outDir, "files", bucket, file);
        await mkdir(path.dirname(dest), { recursive: true });
        await writeFile(dest, Buffer.from(await data.arrayBuffer()));
      }
      console.log(`    downloaded ${files.length} files`);
    }
  } catch (e) {
    failed++;
    summary[`storage:${bucket}`] = `ERROR: ${e.message}`;
    console.error(`  ✗ ${bucket.padEnd(28)} ${e.message}`);
  }
}

await writeFile(
  path.join(outDir, "_manifest.json"),
  JSON.stringify(
    { takenAt: new Date().toISOString(), withPhotos, summary },
    null,
    2,
  ),
);

console.log(
  failed === 0
    ? `\n✅ Backup complete: ${outDir}${withPhotos ? "" : "\n   (run with --photos to include the image files)"}`
    : `\n❌ Backup finished with ${failed} failure(s) — do NOT treat this as a good backup.`,
);
process.exit(failed === 0 ? 0 : 1);
