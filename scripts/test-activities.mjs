/**
 * Activity-model tests (replaces the old digest + incident suites).
 *
 * Proves, against live Supabase: fan-out posting works; each parent sees ONLY
 * their own child's rows (even for a shared class photo); incident privacy
 * holds between classmates; teachers are scoped to their classes; parents
 * can't post; incident notifications fire; both photo buckets stay locked.
 *
 * RUN:  node --env-file=.env.local scripts/test-activities.mjs
 */
import { createClient } from "@supabase/supabase-js";

// Random per run: these accounts live in a real project, so no fixed password.
const TEST_PASSWORD = crypto.randomUUID();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY || !SERVICE) {
  console.error(
    "Missing env (need URL, anon key, and SUPABASE_SERVICE_ROLE_KEY). Run: node --env-file=.env.local scripts/test-activities.mjs",
  );
  process.exit(1);
}

const CLASS_BUCKET = "digest-photos";
const INCIDENT_BUCKET = "incident-photos";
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
  const email = `act-${label}-${stamp}@test.dev`;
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
  console.log("Setting up: class Б1 (ch1+ch2 classmates), class Б2 (ch3), teacher1, parents...\n");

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
  const { data: ch1 } = await admin.from("children").insert({ full_name: "Х1", class_id: c1.id, kindergarten_id: kg, photo_consent: true }).select().single();
  const { data: ch2 } = await admin.from("children").insert({ full_name: "Х2", class_id: c1.id, kindergarten_id: kg, photo_consent: true }).select().single();
  const { data: ch3 } = await admin.from("children").insert({ full_name: "Х3", class_id: c2.id, kindergarten_id: kg }).select().single();

  const { data: invP1 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch1.id, p_full_name: "Э1" });
  const { data: invP2 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch2.id, p_full_name: "Э2" });
  const { data: invT1 } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Багш1" });

  const { client: parent1, uid: p1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP1, p_full_name: "Э1" });
  const { client: parent2 } = await signUp("parent2");
  await parent2.rpc("redeem_invite", { p_code: invP2, p_full_name: "Э2" });
  const { client: teacher1, uid: t1 } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT1, p_full_name: "Багш1" });

  console.log("Fan-out + visibility assertions:\n");

  // Teacher posts a MEAL to the whole class (fan-out: 2 rows, one batch).
  const batch = crypto.randomUUID();
  const fanout = await teacher1.from("activities").insert([
    { kindergarten_id: kg, class_id: c1.id, child_id: ch1.id, type: "meal", note: "Будаатай хуурга", batch_id: batch, created_by: t1 },
    { kindergarten_id: kg, class_id: c1.id, child_id: ch2.id, type: "meal", note: "Будаатай хуурга", batch_id: batch, created_by: t1 },
  ]);
  check("Teacher CAN fan-out a meal to the whole class", !fanout.error);

  const p1rows = (await parent1.from("activities").select("id, child_id, type")).data ?? [];
  check("Parent 1 sees exactly ONE row (their child's)", p1rows.length === 1 && p1rows[0].child_id === ch1.id);
  const p2rows = (await parent2.from("activities").select("id, child_id")).data ?? [];
  check("Parent 2 sees exactly ONE row (their child's)", p2rows.length === 1 && p2rows[0].child_id === ch2.id);

  // Teacher cannot log for another class's child (even inside a valid batch).
  const cross = await teacher1.from("activities").insert([
    { kindergarten_id: kg, class_id: c1.id, child_id: ch1.id, type: "note", note: "ok", created_by: t1 },
    { kindergarten_id: kg, class_id: c2.id, child_id: ch3.id, type: "note", note: "smuggled", created_by: t1 },
  ]);
  check("A batch containing another class's child is REJECTED whole", !!cross.error);

  const parentPost = await parent1.from("activities").insert({
    kindergarten_id: kg, class_id: c1.id, child_id: ch1.id, type: "note", note: "x",
  });
  check("Parent CANNOT post activities", !!parentPost.error);

  console.log("\nIncident privacy + notification assertions:\n");

  // Incident for ch1 only.
  const { data: tpls } = await teacher1.from("incident_templates").select("id, label").limit(1);
  const tpl = tpls[0];
  const { data: inc, error: incErr } = await teacher1
    .from("activities")
    .insert({
      kindergarten_id: kg, class_id: c1.id, child_id: ch1.id, type: "incident",
      template_id: tpl.id, template_label: tpl.label, created_by: t1,
    })
    .select()
    .single();
  check("Teacher CAN log an incident", !incErr && !!inc);

  const p2inc = (await parent2.from("activities").select("id").eq("type", "incident")).data ?? [];
  check("CLASSMATE's parent does NOT see the incident", p2inc.length === 0);

  const p1notif = (await parent1.from("notifications").select("id").eq("type", "incident")).data ?? [];
  check("Parent 1 got an incident notification", p1notif.length === 1);
  const p2notif = (await parent2.from("notifications").select("id").eq("type", "incident")).data ?? [];
  check("Classmate's parent got NO notification", p2notif.length === 0);

  const rcpt = await parent1.from("read_receipts").insert({
    profile_id: p1, kindergarten_id: kg, target_type: "incident", target_id: inc.id,
  });
  check("Parent CAN mark the incident seen", !rcpt.error);

  console.log("\nStorage assertions (both buckets):\n");

  const bytes = new Uint8Array([1, 2, 3, 4]);

  const classPath = `${c1.id}/activity-${stamp}.jpg`;
  const upClass = await teacher1.storage.from(CLASS_BUCKET).upload(classPath, bytes, { contentType: "image/jpeg" });
  check("Teacher CAN upload a class activity photo", !upClass.error);
  const p1class = await parent1.storage.from(CLASS_BUCKET).createSignedUrl(classPath, 60);
  check("Class parent CAN read the class photo", !p1class.error && !!p1class.data?.signedUrl);

  const incPath = `${ch1.id}/incident-${stamp}.jpg`;
  const upInc = await teacher1.storage.from(INCIDENT_BUCKET).upload(incPath, bytes, { contentType: "image/jpeg" });
  check("Teacher CAN upload an incident photo", !upInc.error);
  const p1inc2 = await parent1.storage.from(INCIDENT_BUCKET).createSignedUrl(incPath, 60);
  check("The child's parent CAN read the incident photo", !p1inc2.error && !!p1inc2.data?.signedUrl);
  const p2incPhoto = await parent2.storage.from(INCIDENT_BUCKET).createSignedUrl(incPath, 60);
  check("CLASSMATE's parent CANNOT read the incident photo", !!p2incPhoto.error || !p2incPhoto.data?.signedUrl);

  console.log(failures === 0 ? "\n✅ All activity-model checks passed." : `\n❌ ${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
