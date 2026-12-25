/**
 * Absence notice (Чөлөө) tests. Run AFTER migration 0015.
 *
 * Proves: a parent files only for their OWN child; a classmate's parent can
 * neither read nor write that notice; the child's teacher and the admin can
 * read it; teachers cannot write one; backdating is refused by the trigger;
 * re-declaring the same day edits in place; another kindergarten sees nothing.
 *
 * RUN:  node --env-file=.env.local scripts/test-absence.mjs
 */
import { createClient } from "@supabase/supabase-js";

// Random per run: these accounts live in a real project, so no fixed password.
const TEST_PASSWORD = crypto.randomUUID();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY || !SERVICE) {
  console.error("Missing env (URL, anon key, SUPABASE_SERVICE_ROLE_KEY).");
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
  const email = `abs-${label}-${stamp}@test.dev`;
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
  const code = `A${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
  await fresh(SERVICE).from("director_invites").insert({ code, note: "absence" });
  return code;
}

// Ulaanbaatar dates, matching lib/date.ts.
const UB = 8 * 3600 * 1000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const today = iso(Date.now() + UB);
const tomorrow = iso(Date.now() + UB + 86_400_000);
const yesterday = iso(Date.now() + UB - 86_400_000);

async function main() {
  console.log("Setting up: 2 children in the SAME class, different parents...\n");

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
  const { data: ch2 } = await admin.from("children").insert({ full_name: "Х2", class_id: c1.id, kindergarten_id: kg }).select().single();

  const { data: invP1 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch1.id, p_full_name: "Э1" });
  const { data: invP2 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch2.id, p_full_name: "Э2" });
  const { data: invT1 } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Багш1" });
  const { data: invT2 } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c2.id, p_child_id: null, p_full_name: "Багш2" });

  const { client: parent1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP1, p_full_name: "Э1" });
  const { client: parent2 } = await signUp("parent2");
  await parent2.rpc("redeem_invite", { p_code: invP2, p_full_name: "Э2" });
  const { client: teacher1 } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT1, p_full_name: "Багш1" });
  const { client: teacher2 } = await signUp("teacher2");
  await teacher2.rpc("redeem_invite", { p_code: invT2, p_full_name: "Багш2" });

  const { client: adminB } = await signUp("adminB");
  const bRes = await adminB.rpc("create_kindergarten", {
    p_code: await mintDirectorCode(),
    p_name: "ЦБ",
    p_admin_name: "Б",
  });
  if (bRes.error) throw new Error(`kindergarten B setup: ${bRes.error.message}`);

  console.log("Filing a notice:\n");

  const mine = { kindergarten_id: kg, child_id: ch1.id, date: tomorrow, reason: "sick", note: "Ханиад" };
  const { data: filed, error: fileErr } = await parent1
    .from("absence_notices")
    .insert(mine)
    .select()
    .single();
  check("parent files a notice for their own child", !fileErr && filed?.id);

  const todayFile = await parent2
    .from("absence_notices")
    .insert({ kindergarten_id: kg, child_id: ch2.id, date: today, reason: "sick" });
  check("a notice for TODAY is allowed (child fell ill this morning)", !todayFile.error);

  const forOther = await parent2
    .from("absence_notices")
    .insert({ kindergarten_id: kg, child_id: ch1.id, date: tomorrow, reason: "sick" });
  check("classmate's parent CANNOT file for someone else's child", forOther.error !== null);

  const backdated = await parent1
    .from("absence_notices")
    .insert({ kindergarten_id: kg, child_id: ch1.id, date: yesterday, reason: "other" });
  check("backdating is refused", backdated.error !== null);

  const byTeacher = await teacher1
    .from("absence_notices")
    .insert({ kindergarten_id: kg, child_id: ch2.id, date: tomorrow, reason: "sick" });
  check("teacher CANNOT file a notice (that is what attendance is for)", byTeacher.error !== null);

  console.log("\nWho can read it:\n");

  const t1 = await teacher1.from("absence_notices").select("id, reason").eq("id", filed.id);
  check("the child's teacher reads it", (t1.data ?? []).length === 1);

  const t2 = await teacher2.from("absence_notices").select("id").eq("id", filed.id);
  check("a teacher of ANOTHER class sees nothing", (t2.data ?? []).length === 0);

  const a1 = await admin.from("absence_notices").select("id").eq("id", filed.id);
  check("the director reads it", (a1.data ?? []).length === 1);

  const p2read = await parent2.from("absence_notices").select("id").eq("id", filed.id);
  check("a classmate's parent CANNOT read it", (p2read.data ?? []).length === 0);

  const bRead = await adminB.from("absence_notices").select("id").eq("id", filed.id);
  check("another kindergarten sees nothing", (bRead.data ?? []).length === 0);

  console.log("\nEditing and cancelling:\n");

  const upsert = await parent1.from("absence_notices").upsert(
    { ...mine, reason: "family", note: "Төрсөн өдөр" },
    { onConflict: "child_id,date" },
  );
  const after = await parent1.from("absence_notices").select("id, reason").eq("child_id", ch1.id).eq("date", tomorrow);
  check(
    "re-declaring the same day edits in place (one row)",
    !upsert.error && (after.data ?? []).length === 1 && after.data[0].reason === "family",
  );

  const delByOther = await parent2.from("absence_notices").delete().eq("id", filed.id);
  const stillThere = await parent1.from("absence_notices").select("id").eq("id", filed.id);
  check(
    "another parent CANNOT delete it",
    !delByOther.error ? (stillThere.data ?? []).length === 1 : true,
  );

  const del = await parent1.from("absence_notices").delete().eq("id", filed.id);
  const gone = await parent1.from("absence_notices").select("id").eq("id", filed.id);
  check("the parent cancels their own notice", !del.error && (gone.data ?? []).length === 0);

  console.log(
    failures === 0
      ? "\n✅ All absence-notice checks passed."
      : `\n❌ ${failures} check(s) failed.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
