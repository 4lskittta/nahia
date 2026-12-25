/**
 * Wave 1 tests: child health info, events + RSVP, weekly menu. Run AFTER 0013.
 *
 * Proves: a parent can update ONLY their own child's health fields (and can't
 * rename/move the child); teachers can read allergies for their class; events
 * are admin-written / member-read with per-person RSVP; menus are admin-written
 * / member-read; another kindergarten sees none of it.
 *
 * RUN:  node --env-file=.env.local scripts/test-wave1.mjs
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
  const email = `w1-${label}-${stamp}@test.dev`;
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
  const code = `W${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
  await fresh(SERVICE).from("director_invites").insert({ code, note: "wave1" });
  return code;
}

async function main() {
  console.log("Setting up kindergarten A (teacher, 2 parents) + kindergarten B...\n");

  const { client: admin } = await signUp("admin");
  await admin.rpc("create_kindergarten", { p_code: await mintDirectorCode(), p_name: "ЦA", p_admin_name: "Захирал" });
  const { data: prof } = await admin.from("profiles").select("kindergarten_id").single();
  const kg = prof.kindergarten_id;

  const { data: c1 } = await admin.from("classes").insert({ name: "Б1", kindergarten_id: kg }).select().single();
  const { data: ch1 } = await admin.from("children").insert({ full_name: "Х1", class_id: c1.id, kindergarten_id: kg }).select().single();
  const { data: ch2 } = await admin.from("children").insert({ full_name: "Х2", class_id: c1.id, kindergarten_id: kg }).select().single();

  const { data: invP1 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch1.id, p_full_name: "Э1" });
  const { data: invP2 } = await admin.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: ch2.id, p_full_name: "Э2" });
  const { data: invT1 } = await admin.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Багш1" });

  const { client: parent1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP1, p_full_name: "Э1" });
  const { client: parent2, uid: p2 } = await signUp("parent2");
  await parent2.rpc("redeem_invite", { p_code: invP2, p_full_name: "Э2" });
  const { client: teacher1 } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT1, p_full_name: "Багш1" });

  const { client: adminB } = await signUp("adminB");
  const bRes = await adminB.rpc("create_kindergarten", {
    p_code: await mintDirectorCode(),
    p_name: "ЦБ",
    p_admin_name: "Б",
  });
  if (bRes.error) throw new Error(`kindergarten B setup: ${bRes.error.message}`);

  console.log("Child health info:\n");

  const h1 = await parent1.rpc("update_child_health", {
    p_child_id: ch1.id, p_birthday: "2022-03-15", p_allergies: "самар",
    p_medical_notes: "астма", p_emergency_phone: "99112233",
  });
  check("Parent CAN update their own child's health info", !h1.error);

  const h2 = await parent2.rpc("update_child_health", {
    p_child_id: ch1.id, p_birthday: "2020-01-01", p_allergies: "hack",
    p_medical_notes: "", p_emergency_phone: "",
  });
  check("Another parent CANNOT update that child's health info", !!h2.error);

  const { data: tView } = await teacher1
    .from("children").select("allergies, birthday").eq("id", ch1.id).maybeSingle();
  check("Teacher sees the child's allergies", tView?.allergies === "самар");

  const rename = await parent1.from("children").update({ full_name: "Хакер" }).eq("id", ch1.id).select();
  check("Parent still CANNOT rename the child", !rename.data || rename.data.length === 0);

  console.log("\nEvents + RSVP:\n");

  const { data: ev, error: evErr } = await admin
    .from("events")
    .insert({ kindergarten_id: kg, title: "Эцэг эхийн хурал", event_date: "2030-09-01" })
    .select().single();
  check("Admin CAN create an event", !evErr && !!ev);

  const pEv = await parent1.from("events").insert({ kindergarten_id: kg, title: "hack", event_date: "2030-01-01" });
  check("Parent CANNOT create events", !!pEv.error);

  const pSees = (await parent1.from("events").select("id")).data ?? [];
  check("Parent sees the event", pSees.some((e) => e.id === ev.id));
  const bSees = (await adminB.from("events").select("id")).data ?? [];
  check("Another kindergarten does NOT see it", !bSees.some((e) => e.id === ev.id));

  const r1 = await parent1.from("event_rsvps").upsert(
    { event_id: ev.id, kindergarten_id: kg, profile_id: (await parent1.auth.getUser()).data.user.id, status: "yes" },
    { onConflict: "event_id,profile_id" },
  );
  check("Parent CAN RSVP", !r1.error);

  const forge = await parent1.from("event_rsvps").upsert(
    { event_id: ev.id, kindergarten_id: kg, profile_id: p2, status: "no" },
    { onConflict: "event_id,profile_id" },
  );
  check("Parent CANNOT RSVP as someone else", !!forge.error);

  const counts = (await admin.from("event_rsvps").select("status").eq("event_id", ev.id)).data ?? [];
  check("Admin sees RSVP counts", counts.length === 1 && counts[0].status === "yes");

  console.log("\nWeekly menu:\n");

  const m1 = await admin.from("menus").upsert(
    { kindergarten_id: kg, menu_date: "2030-09-02", body: "Сүүтэй будаа" },
    { onConflict: "kindergarten_id,menu_date" },
  );
  check("Admin CAN write the menu", !m1.error);

  const m2 = await parent1.from("menus").upsert(
    { kindergarten_id: kg, menu_date: "2030-09-03", body: "hack" },
    { onConflict: "kindergarten_id,menu_date" },
  );
  check("Parent CANNOT write the menu", !!m2.error);

  const mSee = (await parent1.from("menus").select("body").eq("menu_date", "2030-09-02")).data ?? [];
  check("Parent CAN read the menu", mSee[0]?.body === "Сүүтэй будаа");
  const mB = (await adminB.from("menus").select("id")).data ?? [];
  check("Another kindergarten does NOT see the menu", mB.length === 0);

  console.log(failures === 0 ? "\n✅ All Wave 1 checks passed." : `\n❌ ${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
