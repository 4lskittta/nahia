/**
 * Phase 2 attendance + notification tests (live Supabase, anon key only).
 *
 * Proves: a teacher can mark only their own class's attendance; marking a child
 * absent alerts that child's parent (and only them); correcting to present clears
 * the alert; parents can read only their own child's attendance and cannot forge it.
 *
 * RUN:  node --env-file=.env.local scripts/test-phase2.mjs
 */
import { createClient } from "@supabase/supabase-js";

// Random per run: these accounts live in a real project, so no fixed password.
const TEST_PASSWORD = crypto.randomUUID();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY || !SERVICE) {
  console.error(
    "Missing env (need URL, anon key, and SUPABASE_SERVICE_ROLE_KEY). Run: node --env-file=.env.local scripts/test-phase2.mjs",
  );
  process.exit(1);
}

async function mintDirectorCode() {
  const svc = createClient(URL, SERVICE, { auth: { persistSession: false } });
  const code = `TEST${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const { error } = await svc
    .from("director_invites")
    .insert({ code, note: "automated test" });
  if (error) throw new Error(`mintDirectorCode: ${error.message}`);
  return code;
}

const stamp = Date.now();
const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
let failures = 0;

function check(name, cond) {
  console[cond ? "log" : "error"](`  ${cond ? "✓" : "✗"} ${name}`);
  if (!cond) failures++;
}
function fresh() {
  return createClient(URL, KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
// Create the user with the service role, already confirmed, then sign in.
// Plain signUp() returns no session once "Confirm email" is on in production,
// which it should be — so these suites would only run with auth weakened.
async function signUp(label) {
  const client = fresh();
  const email = `p2-${label}-${stamp}@test.dev`;
  const admin = fresh(SERVICE);
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (createErr) throw new Error(`signUp ${label}: ${createErr.message}`);
  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password: TEST_PASSWORD,
  });
  if (signInErr) throw new Error(`signIn ${label}: ${signInErr.message}`);
  return { client, uid: created.user.id };
}
async function ids(q) {
  const { data } = await q;
  return (data ?? []).map((r) => r.id);
}

async function main() {
  console.log("Setting up kindergarten with 2 classes, 2 kids, teacher, parents...\n");

  const { client: admin } = await signUp("admin");
  await admin.rpc("create_kindergarten", {
    p_code: await mintDirectorCode(),
    p_name: "ЦA",
    p_admin_name: "Захирал",
  });
  const { data: prof } = await admin.from("profiles").select("kindergarten_id").single();
  const kg = prof.kindergarten_id;

  const { data: c1 } = await admin.from("classes").insert({ name: "Б1", kindergarten_id: kg }).select().single();
  const { data: c2 } = await admin.from("classes").insert({ name: "Б2", kindergarten_id: kg }).select().single();
  const { data: ch1 } = await admin.from("children").insert({ full_name: "Х1", class_id: c1.id, kindergarten_id: kg }).select().single();
  const { data: ch2 } = await admin.from("children").insert({ full_name: "Х2", class_id: c2.id, kindergarten_id: kg }).select().single();

  const { data: invP1 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch1.id, p_full_name: "Э1" });
  const { data: invP2 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch2.id, p_full_name: "Э2" });
  const { data: invT1 } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Б1" });

  const { client: parent1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP1, p_full_name: "Э1" });
  const { client: parent2 } = await signUp("parent2");
  await parent2.rpc("redeem_invite", { p_code: invP2, p_full_name: "Э2" });
  const { client: teacher1, uid: tUid } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT1, p_full_name: "Б1" });

  console.log("Running attendance assertions:\n");

  // Teacher marks class-1 child absent.
  const write1 = await teacher1.from("attendance_records").upsert(
    { child_id: ch1.id, class_id: c1.id, kindergarten_id: kg, date: today, status: "absent", marked_by: tUid },
    { onConflict: "child_id,date" },
  );
  check("Teacher CAN mark their own class's attendance", !write1.error);

  // Teacher tries to mark class-2 child — must be blocked by RLS.
  const write2 = await teacher1.from("attendance_records").insert(
    { child_id: ch2.id, class_id: c2.id, kindergarten_id: kg, date: today, status: "absent", marked_by: tUid },
  );
  check("Teacher CANNOT mark another class's attendance", !!write2.error);

  // Absence alert reached parent 1 only.
  const { data: p1n } = await parent1.from("notifications").select("id, child_id, type");
  check("Parent 1 received an absence alert", p1n?.length === 1 && p1n[0].child_id === ch1.id);
  const { data: p2n } = await parent2.from("notifications").select("id");
  check("Parent 2 received NO alert", (p2n?.length ?? 0) === 0);

  // Attendance visibility.
  const p1a = await ids(parent1.from("attendance_records").select("id"));
  check("Parent 1 sees their child's attendance", p1a.length === 1);
  const p2a = await ids(parent2.from("attendance_records").select("id"));
  check("Parent 2 sees NONE of child 1's attendance", p2a.length === 0);

  // Parent cannot forge attendance.
  const forge = await parent1.from("attendance_records").insert(
    { child_id: ch1.id, class_id: c1.id, kindergarten_id: kg, date: today, status: "present", marked_by: null },
  );
  check("Parent CANNOT write attendance", !!forge.error);

  // Correcting to present clears the alert (idempotent).
  await teacher1.from("attendance_records").upsert(
    { child_id: ch1.id, class_id: c1.id, kindergarten_id: kg, date: today, status: "present", marked_by: tUid },
    { onConflict: "child_id,date" },
  );
  const { data: p1n2 } = await parent1.from("notifications").select("id");
  check("Correcting to present removes the alert", (p1n2?.length ?? 0) === 0);

  console.log(failures === 0 ? "\n✅ All Phase 2 checks passed." : `\n❌ ${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
