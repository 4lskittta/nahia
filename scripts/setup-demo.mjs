/**
 * Creates a realistic demo kindergarten for UI review:
 * admin + teacher + 2 parents, 2 classes, 6 children, attendance, activities,
 * an announcement, and a message thread. Prints the login credentials.
 *
 * RUN:  node --env-file=.env.local scripts/setup-demo.mjs
 */
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
// Random per run and printed at the end: the demo tenant lives on the real site.
const PASS = crypto.randomUUID();
const stamp = Date.now();

function fresh(key = KEY) {
  return createClient(URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
const svc = fresh(SERVICE);

/**
 * Create the demo user with the service role, already confirmed, then sign in.
 *
 * Plain signUp() returns no session once "Confirm email" is switched on in
 * production — which it should be — so every later call ran unauthenticated and
 * the script failed with a confusing null. Creating the user server-side makes
 * the demo work either way, and nobody has to toggle an auth setting to run it.
 */
async function signUp(label) {
  const client = fresh();
  const email = `demo-${label}-${stamp}@test.dev`;
  const { data: created, error: createErr } = await svc.auth.admin.createUser({
    email,
    password: PASS,
    email_confirm: true,
  });
  if (createErr) throw new Error(`${label} create: ${createErr.message}`);

  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password: PASS,
  });
  if (signInErr) throw new Error(`${label} sign-in: ${signInErr.message}`);

  return { client, uid: created.user.id, email };
}
const code = `DEMO${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
await svc.from("director_invites").insert({ code, note: "demo setup" });

const admin = await signUp("admin");
await admin.client.rpc("create_kindergarten", {
  p_code: code,
  p_name: "Нарлаг цэцэрлэг",
  p_admin_name: "Оюунчимэг",
});
const { data: prof, error: profErr } = await admin.client
  .from("profiles")
  .select("kindergarten_id")
  .maybeSingle();
if (profErr || !prof) {
  throw new Error(
    `create_kindergarten did not produce a profile${profErr ? `: ${profErr.message}` : ""}`,
  );
}
const kg = prof.kindergarten_id;

const { data: c1 } = await admin.client.from("classes").insert({ name: "Балчир бүлэг", kindergarten_id: kg }).select().single();
const { data: c2 } = await admin.client.from("classes").insert({ name: "Ахлах бүлэг", kindergarten_id: kg }).select().single();

const names1 = ["Тэмүүлэн", "Анужин", "Мишээл", "Билгүүн"];
const names2 = ["Хулан", "Ирмүүн"];
const kids1 = [];
for (const n of names1) {
  const { data } = await admin.client.from("children").insert({ full_name: n, class_id: c1.id, kindergarten_id: kg, photo_consent: n !== "Мишээл" }).select().single();
  kids1.push(data);
}
for (const n of names2) {
  await admin.client.from("children").insert({ full_name: n, class_id: c2.id, kindergarten_id: kg, photo_consent: true });
}

const { data: invT } = await admin.client.rpc("create_invite", { p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Сарангэрэл багш" });
const { data: invP1 } = await admin.client.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: kids1[0].id, p_full_name: "Батбаяр" });
const { data: invP2 } = await admin.client.rpc("create_invite", { p_role: "parent", p_class_id: null, p_child_id: kids1[1].id, p_full_name: "Сувдаа" });

const teacher = await signUp("teacher");
await teacher.client.rpc("redeem_invite", { p_code: invT, p_full_name: "Сарангэрэл багш" });
const parent1 = await signUp("parent1");
await parent1.client.rpc("redeem_invite", { p_code: invP1, p_full_name: "Батбаяр" });
const parent2 = await signUp("parent2");
await parent2.client.rpc("redeem_invite", { p_code: invP2, p_full_name: "Сувдаа" });

// Attendance today (one absent → alert), some activities, announcement, chat.
const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
for (const [i, kid] of kids1.entries()) {
  await teacher.client.from("attendance_records").upsert(
    { child_id: kid.id, class_id: c1.id, kindergarten_id: kg, date: today, status: i === 3 ? "absent" : "present", marked_by: teacher.uid },
    { onConflict: "child_id,date" },
  );
}
const batch = crypto.randomUUID();
await teacher.client.from("activities").insert(
  kids1.map((k) => ({ kindergarten_id: kg, class_id: c1.id, child_id: k.id, type: "meal", note: "Өглөөний цай: сүүтэй будаа, алим", batch_id: batch, created_by: teacher.uid })),
);
await teacher.client.from("activities").insert(
  kids1.map((k) => ({ kindergarten_id: kg, class_id: c1.id, child_id: k.id, type: "nap", note: "2 цаг сайн унтсан", batch_id: crypto.randomUUID(), created_by: teacher.uid })),
);
const { data: tpl } = await teacher.client.from("incident_templates").select("id, label").order("sort_order").limit(1).single();
await teacher.client.from("activities").insert({
  kindergarten_id: kg, class_id: c1.id, child_id: kids1[0].id, type: "incident",
  template_id: tpl.id, template_label: tpl.label, note: "Маргааш нөөц өмд авчрахад болно",
  batch_id: crypto.randomUUID(), created_by: teacher.uid,
});
await admin.client.from("announcements").insert({ kindergarten_id: kg, title: "Даваа гарагт амарна", body: "Багш нарын сургалттай тул хүүхдээ гэртээ асарна уу.", created_by: admin.uid });
const { data: threadId } = await parent1.client.rpc("get_or_create_thread", { p_teacher_id: teacher.uid, p_parent_id: parent1.uid, p_child_id: kids1[0].id });
await parent1.client.from("messages").insert({ thread_id: threadId, kindergarten_id: kg, sender_id: parent1.uid, body: "Сайн байна уу, багшаа! Тэмүүлэн өнөөдөр сайн байсан уу?" });

console.log(JSON.stringify({
  password: PASS,
  admin: admin.email,
  teacher: teacher.email,
  parent1: parent1.email,
  parent2: parent2.email,
}, null, 2));
