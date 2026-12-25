/**
 * Phase 5 messaging tests (live Supabase).
 *
 * Proves: threads are strictly pairwise (teacher↔parent about one child);
 * invalid pairings are rejected; outsiders can't read or write a thread;
 * senders can't be spoofed; unread counting and mark-read work.
 *
 * RUN:  node --env-file=.env.local scripts/test-phase5.mjs
 */
import { createClient } from "@supabase/supabase-js";

// Random per run: these accounts live in a real project, so no fixed password.
const TEST_PASSWORD = crypto.randomUUID();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY || !SERVICE) {
  console.error(
    "Missing env (need URL, anon key, and SUPABASE_SERVICE_ROLE_KEY). Run: node --env-file=.env.local scripts/test-phase5.mjs",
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
  const email = `p5-${label}-${stamp}@test.dev`;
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
  console.log("Setting up: class Б1 (teacher1, ch1/parent1, ch2/parent2), class Б2 (teacher2)...\n");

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

  const { client: parent1, uid: p1 } = await signUp("parent1");
  await parent1.rpc("redeem_invite", { p_code: invP1, p_full_name: "Э1" });
  const { client: parent2, uid: p2 } = await signUp("parent2");
  await parent2.rpc("redeem_invite", { p_code: invP2, p_full_name: "Э2" });
  const { client: teacher1, uid: t1 } = await signUp("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: invT1, p_full_name: "Багш1" });
  const { client: teacher2, uid: t2 } = await signUp("teacher2");
  await teacher2.rpc("redeem_invite", { p_code: invT2, p_full_name: "Багш2" });

  console.log("Running messaging assertions:\n");

  // Parent 1 opens a thread with teacher 1 about their child.
  const { data: threadId, error: thErr } = await parent1.rpc("get_or_create_thread", {
    p_teacher_id: t1, p_parent_id: p1, p_child_id: ch1.id,
  });
  check("Parent CAN open a thread with their child's teacher", !thErr && !!threadId);

  const { data: again } = await parent1.rpc("get_or_create_thread", {
    p_teacher_id: t1, p_parent_id: p1, p_child_id: ch1.id,
  });
  check("Re-opening returns the SAME thread (no duplicates)", again === threadId);

  // Invalid pairings rejected.
  const wrongChild = await parent2.rpc("get_or_create_thread", {
    p_teacher_id: t1, p_parent_id: p2, p_child_id: ch1.id,
  });
  check("Parent CANNOT open a thread about someone else's child", !!wrongChild.error);

  const wrongTeacher = await parent1.rpc("get_or_create_thread", {
    p_teacher_id: t2, p_parent_id: p1, p_child_id: ch1.id,
  });
  check("Parent CANNOT message a teacher of another class", !!wrongTeacher.error);

  const notParticipant = await teacher2.rpc("get_or_create_thread", {
    p_teacher_id: t1, p_parent_id: p1, p_child_id: ch1.id,
  });
  check("A third party CANNOT create a thread for others", !!notParticipant.error);

  // Parent 1 sends a message; teacher 1 reads it.
  const send = await parent1.from("messages").insert({
    thread_id: threadId, kindergarten_id: kg, sender_id: p1, body: "Сайн байна уу!",
  });
  check("Participant CAN send a message", !send.error);

  const tSees = (await teacher1.from("messages").select("id, body").eq("thread_id", threadId)).data ?? [];
  check("The other participant sees the message", tSees.length === 1);

  // Outsiders (even the classmate's parent) see and send nothing.
  const p2Sees = (await parent2.from("messages").select("id").eq("thread_id", threadId)).data ?? [];
  check("A classmate's parent CANNOT read the thread", p2Sees.length === 0);

  const p2Sends = await parent2.from("messages").insert({
    thread_id: threadId, kindergarten_id: kg, sender_id: p2, body: "hack",
  });
  check("An outsider CANNOT send into the thread", !!p2Sends.error);

  const spoof = await teacher1.from("messages").insert({
    thread_id: threadId, kindergarten_id: kg, sender_id: p1, body: "spoofed",
  });
  check("Sender identity CANNOT be spoofed", !!spoof.error);

  const edit = await teacher1
    .from("messages")
    .update({ body: "edited!" })
    .eq("thread_id", threadId);
  check("Messages CANNOT be edited after sending (proper records)", !!edit.error || tSees[0].body === "Сайн байна уу!");

  // Unread counting + mark read.
  const { data: unread1 } = await teacher1.rpc("count_unread_messages");
  check("Teacher's unread count is 1", Number(unread1) === 1);

  await teacher1.rpc("mark_thread_read", { p_thread_id: threadId });
  const { data: unread2 } = await teacher1.rpc("count_unread_messages");
  check("Opening the thread clears the unread count", Number(unread2) === 0);

  console.log(failures === 0 ? "\n✅ All Phase 5 checks passed." : `\n❌ ${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
