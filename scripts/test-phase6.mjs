/**
 * Phase 6 announcement tests (live Supabase).
 *
 * Proves: only the admin can post; everyone in the kindergarten (teacher +
 * parent) can read; another kindergarten sees nothing; read receipts work and
 * the admin can count them.
 *
 * RUN:  node --env-file=.env.local scripts/test-phase6.mjs
 */
import { createClient } from "@supabase/supabase-js";

// Random per run: these accounts live in a real project, so no fixed password.
const TEST_PASSWORD = crypto.randomUUID();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY || !SERVICE) {
  console.error(
    "Missing env (need URL, anon key, and SUPABASE_SERVICE_ROLE_KEY). Run: node --env-file=.env.local scripts/test-phase6.mjs",
  );
  process.exit(1);
}

const stamp = Date.now();
let failures = 0;

function check(name, cond) {
  console[cond ? "log" : "error"](`  ${cond ? "✓" : "✗"} ${name}`);
  if (!cond) failures++;
}
function fresh(key = KEY) {
  return createClient(URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
// Create the user with the service role, already confirmed, then sign in.
// Plain signUp() returns no session once "Confirm email" is on in production,
// which it should be — so these suites would only run with auth weakened.
async function signUp(label) {
  const client = fresh();
  const email = `p6-${label}-${stamp}@test.dev`;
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
async function mintDirectorCode() {
  const svc = fresh(SERVICE);
  const code = `TEST${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const { error } = await svc
    .from("director_invites")
    .insert({ code, note: "automated test" });
  if (error) throw new Error(`mintDirectorCode: ${error.message}`);
  return code;
}

async function main() {
  console.log("Setting up kindergarten A (admin, teacher, parent) + kindergarten B...\n");

  const { client: admin, uid: aUid } = await signUp("admin");
  await admin.rpc("create_kindergarten", {
    p_code: await mintDirectorCode(),
    p_name: "ЦA",
    p_admin_name: "Захирал",
  });
  const { data: prof } = await admin.from("profiles").select("kindergarten_id").single();
  const kg = prof.kindergarten_id;

  const { data: c1 } = await admin.from("classes").insert({ name: "Б1", kindergarten_id: kg }).select().single();
  const { data: ch1 } = await admin.from("children").insert({ full_name: "Х1", class_id: c1.id, kindergarten_id: kg }).select().single();
  const { data: invP } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch1.id, p_full_name: "Э1" });
  const { data: invT } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Б1" });

  const { client: parent1, uid: p1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP, p_full_name: "Э1" });
  const { client: teacher1, uid: t1 } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT, p_full_name: "Б1" });

  const { client: adminB } = await signUp("adminB");
  await adminB.rpc("create_kindergarten", {
    p_code: await mintDirectorCode(),
    p_name: "ЦБ",
    p_admin_name: "Захирал Б",
  });

  console.log("Running announcement assertions:\n");

  const { data: ann, error: annErr } = await admin
    .from("announcements")
    .insert({ kindergarten_id: kg, title: "Маргааш амарна", body: "Багш нарын зөвлөгөөн болно.", created_by: aUid })
    .select()
    .single();
  check("Admin CAN post an announcement", !annErr && !!ann);

  const tPost = await teacher1.from("announcements").insert({
    kindergarten_id: kg, title: "hack", created_by: t1,
  });
  check("Teacher CANNOT post announcements", !!tPost.error);
  const pPost = await parent1.from("announcements").insert({
    kindergarten_id: kg, title: "hack", created_by: p1,
  });
  check("Parent CANNOT post announcements", !!pPost.error);

  const pSees = (await parent1.from("announcements").select("id")).data ?? [];
  check("Parent sees the announcement", pSees.some((a) => a.id === ann.id));
  const tSees = (await teacher1.from("announcements").select("id")).data ?? [];
  check("Teacher sees the announcement", tSees.some((a) => a.id === ann.id));

  const bSees = (await adminB.from("announcements").select("id")).data ?? [];
  check("Another kindergarten sees NOTHING", !bSees.some((a) => a.id === ann.id));

  // Receipts: parent + teacher mark seen; admin counts both.
  const r1 = await parent1.from("read_receipts").insert({
    profile_id: p1, kindergarten_id: kg, target_type: "announcement", target_id: ann.id,
  });
  check("Parent CAN mark the announcement seen", !r1.error);
  await teacher1.from("read_receipts").insert({
    profile_id: t1, kindergarten_id: kg, target_type: "announcement", target_id: ann.id,
  });

  const counts = (await admin
    .from("read_receipts")
    .select("id")
    .eq("target_type", "announcement")
    .eq("target_id", ann.id)).data ?? [];
  check("Admin sees the read count (2 receipts)", counts.length === 2);

  console.log(failures === 0 ? "\n✅ All Phase 6 checks passed." : `\n❌ ${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
