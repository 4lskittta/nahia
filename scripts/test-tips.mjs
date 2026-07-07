/**
 * Phase 8b appreciation/tips tests (live Supabase). Run AFTER migration 0012.
 *
 * Proves: admin (only) toggles tips_enabled; a teacher can set their payment QR;
 * a parent of the teacher's class can read the QR (profile field + signed URL);
 * a parent from another class CANNOT read that teacher's QR image.
 *
 * RUN:  node --env-file=.env.local scripts/test-tips.mjs
 */
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY || !SERVICE) {
  console.error("Missing env (URL, anon key, SUPABASE_SERVICE_ROLE_KEY).");
  process.exit(1);
}

const BUCKET = "payment-qr";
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
async function signUp(label) {
  const client = fresh();
  const { data, error } = await client.auth.signUp({
    email: `tip-${label}-${stamp}@test.dev`,
    password: "password123",
  });
  if (error) throw new Error(`signUp ${label}: ${error.message}`);
  if (!data.session) throw new Error("Disable 'Confirm email' in Supabase Auth.");
  return { client, uid: data.user.id };
}
async function mintDirectorCode() {
  const svc = fresh(SERVICE);
  const code = `TEST${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  await svc.from("director_invites").insert({ code, note: "tips test" });
  return code;
}

async function main() {
  console.log("Setting up: 2 classes, teacher of class1, parent in class1, parent in class2...\n");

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
  const { data: invT1 } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Багш1" });

  const { client: parent1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP1, p_full_name: "Э1" });
  const { client: parent2 } = await signUp("parent2");
  await parent2.rpc("redeem_invite", { p_code: invP2, p_full_name: "Э2" });
  const { client: teacher1, uid: t1 } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT1, p_full_name: "Багш1" });

  console.log("Running tips assertions:\n");

  // Only admin can toggle tips.
  const badToggle = await teacher1.rpc("set_tips_enabled", { p_enabled: true });
  check("Teacher CANNOT enable tips", !!badToggle.error);
  const okToggle = await admin.rpc("set_tips_enabled", { p_enabled: true });
  check("Admin CAN enable tips", !okToggle.error);

  // Teacher uploads a QR + sets label/path.
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const qrPath = `${t1}/qr.jpg`;
  const up = await teacher1.storage.from(BUCKET).upload(qrPath, bytes, { contentType: "image/jpeg", upsert: true });
  check("Teacher CAN upload their payment QR", !up.error);
  const setProf = await teacher1.from("profiles").update({ payment_qr_path: qrPath, payment_label: "Хаан банк" }).eq("id", t1);
  check("Teacher CAN set their QR path/label", !setProf.error);

  // A parent from ANOTHER class cannot upload to the teacher's folder.
  const foreignUp = await parent2.storage.from(BUCKET).upload(`${t1}/hack.jpg`, bytes, { contentType: "image/jpeg" });
  check("A non-owner CANNOT write to the teacher's QR folder", !!foreignUp.error);

  // Parent in the teacher's class can read the QR (field + signed URL).
  const { data: seenTeacher } = await parent1.from("profiles").select("payment_qr_path, payment_label").eq("id", t1).maybeSingle();
  check("Class parent CAN read the teacher's QR fields", seenTeacher?.payment_qr_path === qrPath);
  const p1sign = await parent1.storage.from(BUCKET).createSignedUrl(qrPath, 60);
  check("Class parent CAN sign the QR image", !p1sign.error && !!p1sign.data?.signedUrl);

  // Parent from another class cannot read this teacher's QR image.
  const p2sign = await parent2.storage.from(BUCKET).createSignedUrl(qrPath, 60);
  check("A non-class parent CANNOT sign the QR image", !!p2sign.error || !p2sign.data?.signedUrl);

  console.log(failures === 0 ? "\n✅ All tips checks passed." : `\n❌ ${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
