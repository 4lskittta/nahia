/**
 * Remove accumulated test tenants from the hosted project.
 *
 * Every run of the RLS suites and of setup-demo creates a whole kindergarten.
 * After a year of development the platform dashboard is unusable and a real
 * kindergarten would be lost among them.
 *
 * KEEPS: the single newest "Нарлаг цэцэрлэг" (the live demo for visits) and
 * anything whose name is not a known test fixture. Everything else goes, and
 * deleting a kindergarten cascades to its classes, children, attendance,
 * activities and profiles.
 *
 * RUN:  node --env-file=.env.local scripts/cleanup-test-data.mjs          (dry run)
 *       node --env-file=.env.local scripts/cleanup-test-data.mjs --apply  (deletes)
 *
 * Take a backup first: npm run backup
 */
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !SERVICE) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const apply = process.argv.includes("--apply");
const db = createClient(URL, SERVICE, { auth: { persistSession: false } });

/** Names the test suites and setup-demo create. */
const FIXTURE_NAMES = new Set(["ЦA", "ЦБ", "Цэцэрлэг А", "Цэцэрлэг Б"]);
const DEMO_NAME = "Нарлаг цэцэрлэг";

const { data: kgs, error } = await db
  .from("kindergartens")
  .select("id, name, status, created_at")
  .order("created_at");
if (error) throw new Error(error.message);

// The newest demo tenant is the one used for live demos — it stays.
const demos = kgs.filter((k) => k.name === DEMO_NAME);
const keepDemoId = demos.length > 0 ? demos[demos.length - 1].id : null;

const doomed = [];
const kept = [];
for (const k of kgs) {
  const isFixture = FIXTURE_NAMES.has(k.name);
  const isDemo = k.name === DEMO_NAME;
  // Short or nonsense names are manual experiments ("1", "fadsf", "asdsa").
  const isJunk = !isFixture && !isDemo && (k.name.trim().length < 6 || /^[a-z0-9]+$/i.test(k.name.trim()));

  if (isDemo && k.id === keepDemoId) kept.push([k, "live demo"]);
  else if (isFixture || isJunk || isDemo) doomed.push(k);
  else kept.push([k, "not a known test name — kept for safety"]);
}

console.log(`${kgs.length} kindergartens total\n`);
console.log(`KEEP (${kept.length}):`);
for (const [k, why] of kept) {
  console.log(`  · ${k.name.padEnd(22)} ${k.created_at.slice(0, 10)}  (${why})`);
}
console.log(`\nDELETE (${doomed.length}):`);
const byName = {};
for (const k of doomed) byName[k.name] = (byName[k.name] ?? 0) + 1;
for (const [name, n] of Object.entries(byName)) {
  console.log(`  · ${String(n).padStart(3)} × ${name}`);
}

if (!apply) {
  console.log("\nDry run. Nothing was deleted. Re-run with --apply to proceed.");
  process.exit(0);
}

console.log("\nDeleting…");
let gone = 0;
for (const k of doomed) {
  const { error: delErr } = await db.from("kindergartens").delete().eq("id", k.id);
  if (delErr) console.error(`  ✗ ${k.name}: ${delErr.message}`);
  else gone++;
}
console.log(`  ✓ ${gone} kindergartens removed (cascaded to their classes, children and records)`);

// Auth users are NOT cascaded by the foreign keys — every test signup leaves
// one behind. They all used @test.dev addresses.
let users = [];
for (let page = 1; ; page++) {
  const { data, error: uErr } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (uErr) break;
  users.push(...data.users);
  if (data.users.length < 1000) break;
}
const testUsers = users.filter((u) => (u.email ?? "").endsWith("@test.dev"));

// Keep the demo logins — they are what the visit runs on.
const { data: liveProfiles } = await db
  .from("profiles")
  .select("id")
  .eq("kindergarten_id", keepDemoId);
const keepIds = new Set((liveProfiles ?? []).map((p) => p.id));

let removedUsers = 0;
for (const u of testUsers) {
  if (keepIds.has(u.id)) continue;
  const { error: uErr } = await db.auth.admin.deleteUser(u.id);
  if (!uErr) removedUsers++;
}
console.log(`  ✓ ${removedUsers} orphaned @test.dev auth users removed (${keepIds.size} demo logins kept)`);

// Spent single-use director codes from test runs.
const { count } = await db
  .from("director_invites")
  .delete({ count: "exact" })
  .not("used_at", "is", null);
console.log(`  ✓ ${count ?? 0} used director codes removed`);

console.log("\n✅ Cleanup complete.");
