/**
 * Phase 8b appreciation tests — ANONYMOUS school-pooled ledger. Run AFTER 0012.
 *
 * Proves: only admin toggles tips + sets the school QR; a parent of the
 * teacher's class can declare a tip; a parent of ANOTHER class cannot; a
 * teacher can NEVER read raw tip rows; the teacher's aggregate hides the
 * CURRENT month and reveals CLOSED months (no names); the admin payout view
 * works and is admin-only.
 *
 * RUN:  node --env-file=.env.local scripts/test-tips.mjs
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

const BUCKET = "tip-qr";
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
  const email = `tip-${label}-${stamp}@test.dev`;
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
  await fresh(SERVICE).from("director_invites").insert({ code: `T${stamp}`.slice(0, 8), note: "tips" });
  return `T${stamp}`.slice(0, 8);
}

async function main() {
  console.log("Setting up: class1 (teacher1, parent1), class2 (parent2)...\n");
  const svc = fresh(SERVICE);

  const { client: admin } = await signUp("admin");
  await admin.rpc("create_kindergarten", { p_code: await mintDirectorCode(), p_name: "ЦA", p_admin_name: "Захирал" });
  const { data: prof } = await admin.from("profiles").select("kindergarten_id").single();
  const kg = prof.kindergarten_id;

  const { data: c1 } = await admin.from("classes").insert({ name: "Б1", kindergarten_id: kg }).select().single();
  const { data: c2 } = await admin.from("classes").insert({ name: "Б2", kindergarten_id: kg }).select().single();
  const { data: ch1 } = await admin.from("children").insert({ full_name: "Х1", class_id: c1.id, kindergarten_id: kg }).select().single();
  const { data: ch2 } = await admin.from("children").insert({ full_name: "Х2", class_id: c2.id, kindergarten_id: kg }).select().single();

  const { data: invP1 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch1.id, p_full_name: "Э1" });
  const { data: invP2 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch2.id, p_full_name: "Э2" });
  const { data: invT1 } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Багш1" });

  const { client: parent1, uid: p1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP1, p_full_name: "Э1" });
  const { client: parent2 } = await signUp("parent2");
  await parent2.rpc("redeem_invite", { p_code: invP2, p_full_name: "Э2" });
  const { client: teacher1, uid: t1 } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT1, p_full_name: "Багш1" });

  console.log("Toggle + QR (admin only):\n");
  check("Teacher CANNOT enable tips", !!(await teacher1.rpc("set_tips_enabled", { p_enabled: true })).error);
  check("Admin CAN enable tips", !(await admin.rpc("set_tips_enabled", { p_enabled: true })).error);

  const bytes = new Uint8Array([1, 2, 3, 4]);
  const qrPath = `${kg}/qr.jpg`;
  check("Admin CAN upload the school QR", !(await admin.storage.from(BUCKET).upload(qrPath, bytes, { contentType: "image/jpeg", upsert: true })).error);
  check("A parent CANNOT upload a school QR", !!(await parent1.storage.from(BUCKET).upload(`${kg}/hack.jpg`, bytes, { contentType: "image/jpeg" })).error);
  check("Any class parent CAN read the school QR", !(await parent1.storage.from(BUCKET).createSignedUrl(qrPath, 60)).error);

  console.log("\nDeclarations + anonymity:\n");

  const decl = await parent1.from("tips").insert({ teacher_id: t1, parent_id: p1, kindergarten_id: kg, amount: 20000 });
  check("Class parent CAN declare a tip", !decl.error);

  const wrong = await parent2.from("tips").insert({ teacher_id: t1, parent_id: (await parent2.auth.getUser()).data.user.id, kindergarten_id: kg, amount: 5000 });
  check("A non-class parent CANNOT declare for that teacher", !!wrong.error);

  const teacherRaw = (await teacher1.from("tips").select("id, amount, parent_id")).data ?? [];
  check("Teacher CANNOT read raw tip rows", teacherRaw.length === 0);

  const parentOwn = (await parent1.from("tips").select("id")).data ?? [];
  check("Parent CAN see their own declaration", parentOwn.length === 1);

  // Current month is HIDDEN from the teacher's aggregate.
  const nowTotals = (await teacher1.rpc("teacher_tip_totals")).data ?? [];
  check("Current-month tip is HIDDEN from the teacher", nowTotals.length === 0);

  // Move the row to a past month (service role) → now it's a CLOSED month.
  await svc.from("tips").update({ period: "2020-01" }).eq("teacher_id", t1);
  const closedTotals = (await teacher1.rpc("teacher_tip_totals")).data ?? [];
  check("Closed-month total IS revealed to the teacher", closedTotals.some((r) => r.period === "2020-01" && Number(r.total) === 20000));

  console.log("\nAdmin payout report:\n");
  const adminView = (await admin.rpc("admin_tip_totals")).data ?? [];
  check("Admin sees per-teacher totals", adminView.some((r) => r.teacher_id === t1 && Number(r.total) === 20000));
  check("Teacher CANNOT read the admin report", !!(await teacher1.rpc("admin_tip_totals")).error);

  console.log(failures === 0 ? "\n✅ All tips checks passed." : `\n❌ ${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
