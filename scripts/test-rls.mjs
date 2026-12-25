/**
 * Automated Row Level Security isolation test.
 *
 * Proves — against the LIVE Supabase project, using only the public anon key —
 * that a parent cannot read another child's data, a teacher only sees their
 * assigned class, and one kindergarten cannot read another's data.
 *
 * PREREQUISITES:
 *   1. Run supabase/migrations/0001_phase1_foundation.sql in the SQL Editor.
 *   2. Disable email confirmation: Supabase Dashboard → Authentication →
 *      Sign In / Providers → Email → turn OFF "Confirm email".
 *
 * RUN:  node --env-file=.env.local scripts/test-rls.mjs
 */
import { createClient } from "@supabase/supabase-js";

// Random per run: these accounts live in a real project, so no fixed password.
const TEST_PASSWORD = crypto.randomUUID();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY) {
  console.error("Missing env. Run with: node --env-file=.env.local scripts/test-rls.mjs");
  process.exit(1);
}
if (!SERVICE) {
  console.error(
    "Missing SUPABASE_SERVICE_ROLE_KEY in .env.local (needed to mint director codes for tests).\n" +
      "Copy it from Supabase → Project Settings → API → service_role.",
  );
  process.exit(1);
}

/** Mint a director code directly (service role = trusted server context). */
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
let failures = 0;

function check(name, cond) {
  if (cond) {
    console.log(`  ✓ ${name}`);
  } else {
    console.error(`  ✗ ${name}`);
    failures++;
  }
}

/** Fresh isolated client (each "user" keeps its own in-memory session). */
function freshClient(key = KEY) {
  return createClient(URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Created with the service role and already confirmed, then signed in. Plain
// signUp() returns no session once "Confirm email" is on in production, which
// it should be — this suite must not require auth to be weakened to run.
async function signUpUser(label) {
  const client = freshClient();
  const email = `rls-${label}-${stamp}@test.dev`;
  const admin = freshClient(SERVICE);
  const { error: createErr } = await admin.auth.admin.createUser({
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
  return client;
}

async function main() {
  console.log("Setting up two kindergartens with children, parents, teacher...\n");

  // --- Kindergarten A: admin, 2 classes, 2 children ---
  const adminA = await signUpUser("adminA");
  await adminA.rpc("create_kindergarten", {
    p_code: await mintDirectorCode(),
    p_name: "Цэцэрлэг А",
    p_admin_name: "Захирал А",
  });

  const { data: c1 } = await adminA
    .from("classes")
    .insert({ name: "Бүлэг 1", kindergarten_id: await kgId(adminA) })
    .select()
    .single();
  const { data: c2 } = await adminA
    .from("classes")
    .insert({ name: "Бүлэг 2", kindergarten_id: await kgId(adminA) })
    .select()
    .single();

  const { data: ch1 } = await adminA
    .from("children")
    .insert({ full_name: "Хүүхэд 1", class_id: c1.id, kindergarten_id: c1.kindergarten_id })
    .select()
    .single();
  const { data: ch2 } = await adminA
    .from("children")
    .insert({ full_name: "Хүүхэд 2", class_id: c2.id, kindergarten_id: c2.kindergarten_id })
    .select()
    .single();

  const { data: inviteP1 } = await adminA.rpc("create_invite", {
    p_role: "parent", p_class_id: null, p_child_id: ch1.id, p_full_name: "Эцэг 1",
  });
  const { data: inviteP2 } = await adminA.rpc("create_invite", {
    p_role: "parent", p_class_id: null, p_child_id: ch2.id, p_full_name: "Эцэг 2",
  });
  const { data: inviteT1 } = await adminA.rpc("create_invite", {
    p_role: "teacher", p_class_id: c1.id, p_child_id: null, p_full_name: "Багш 1",
  });

  // --- Redeem invites as parents / teacher ---
  const parent1 = await signUpUser("parent1");
  await parent1.rpc("redeem_invite", { p_code: inviteP1, p_full_name: "Эцэг 1" });

  const parent2 = await signUpUser("parent2");
  await parent2.rpc("redeem_invite", { p_code: inviteP2, p_full_name: "Эцэг 2" });

  const teacher1 = await signUpUser("teacher1");
  await teacher1.rpc("redeem_invite", { p_code: inviteT1, p_full_name: "Багш 1" });

  // --- Kindergarten B: separate tenant, its own child ---
  const adminB = await signUpUser("adminB");
  await adminB.rpc("create_kindergarten", {
    p_code: await mintDirectorCode(),
    p_name: "Цэцэрлэг Б",
    p_admin_name: "Захирал Б",
  });

  console.log("\nRunning RLS assertions:\n");

  // Parent isolation
  const p1Kids = await ids(parent1.from("children").select("id"));
  check("Parent 1 sees exactly their own child", eq(p1Kids, [ch1.id]));

  const p2Kids = await ids(parent2.from("children").select("id"));
  check("Parent 2 sees exactly their own child", eq(p2Kids, [ch2.id]));
  check("Parent 1 CANNOT see Parent 2's child", !p1Kids.includes(ch2.id));

  // Teacher isolation
  const t1Kids = await ids(teacher1.from("children").select("id"));
  check("Teacher of class 1 sees only class-1 children", eq(t1Kids, [ch1.id]));
  check("Teacher CANNOT see class-2 child", !t1Kids.includes(ch2.id));

  // Admin scope
  const aKids = await ids(adminA.from("children").select("id"));
  check("Admin A sees all children in their kindergarten", eq(aKids, [ch1.id, ch2.id]));

  // Cross-tenant isolation
  const bKids = await ids(adminB.from("children").select("id"));
  check("Admin B (other kindergarten) sees NONE of A's children", bKids.length === 0);

  // Invites are admin-only
  const p1Invites = await ids(parent1.from("invites").select("id"));
  check("Parent CANNOT read invites", p1Invites.length === 0);

  console.log("\nRunning standing-code (bulk registration) assertions:\n");

  // Every child automatically gets a 2-use parent code on creation.
  const { data: autoInv } = await adminA
    .from("invites")
    .select("code, max_uses, use_count")
    .eq("child_id", ch1.id)
    .eq("auto", true)
    .maybeSingle();
  check("A standing 2-use parent code auto-exists for a new child", autoInv?.max_uses === 2);

  // Both parents can use it; a third redeemer is rejected.
  const parentB = await signUpUser("parentB");
  const r1 = await parentB.rpc("redeem_invite", { p_code: autoInv.code, p_full_name: "Аав" });
  check("Parent #1 CAN redeem the standing code", !r1.error);

  const parentC = await signUpUser("parentC");
  const r2 = await parentC.rpc("redeem_invite", { p_code: autoInv.code, p_full_name: "Ээж" });
  check("Parent #2 CAN redeem the same code", !r2.error);

  const bKidsSeen = await ids(parentC.from("children").select("id"));
  check("Second parent sees the child", eq(bKidsSeen, [ch1.id]));

  const parentD = await signUpUser("parentD");
  const r3 = await parentD.rpc("redeem_invite", { p_code: autoInv.code, p_full_name: "Хэн нэгэн" });
  check("A THIRD redeemer is rejected (code exhausted)", !!r3.error);

  console.log(
    failures === 0
      ? `\n✅ All RLS checks passed.`
      : `\n❌ ${failures} RLS check(s) FAILED.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

async function kgId(client) {
  // Read from the caller's own profile (allowed by the profiles_select_own policy).
  const { data } = await client.from("profiles").select("kindergarten_id").single();
  return data.kindergarten_id;
}
async function ids(query) {
  const { data } = await query;
  return (data ?? []).map((r) => r.id);
}
function eq(a, b) {
  const A = [...a].sort();
  const B = [...b].sort();
  return A.length === B.length && A.every((v, i) => v === B[i]);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
