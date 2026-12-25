/**
 * Platform-layer tests (live Supabase).
 *
 * Proves: kindergarten creation is GATED (no code = no kindergarten); ordinary
 * users cannot call platform RPCs or read director invites; a platform admin
 * can mint codes, see the aggregate overview, and suspend/activate/delete.
 *
 * Uses the service-role key to temporarily grant a throwaway test user
 * platform-admin rights, then cleans up.
 *
 * RUN:  node --env-file=.env.local scripts/test-platform.mjs
 */
import { createClient } from "@supabase/supabase-js";

// Random per run: these accounts live in a real project, so no fixed password.
const TEST_PASSWORD = crypto.randomUUID();

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY || !SERVICE) {
  console.error(
    "Missing env (need URL, anon key, and SUPABASE_SERVICE_ROLE_KEY). Run: node --env-file=.env.local scripts/test-platform.mjs",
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
  const email = `plat-${label}-${stamp}@test.dev`;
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

async function main() {
  const svc = fresh(SERVICE);

  console.log("Gating checks (ordinary users):\n");

  // A stranger cannot create a kindergarten without a valid code.
  const { client: stranger } = await signUp("stranger");
  const open = await stranger.rpc("create_kindergarten", {
    p_code: "WRONGCODE",
    p_name: "Хакер цэцэрлэг",
    p_admin_name: "Хэн нэгэн",
  });
  check("Cannot create a kindergarten with an invalid code", !!open.error);

  // Ordinary users cannot use platform powers.
  const mint = await stranger.rpc("create_director_invite", { p_note: "x" });
  check("Ordinary user CANNOT mint director codes", !!mint.error);
  const over = await stranger.rpc("platform_overview");
  check("Ordinary user CANNOT read platform overview", !!over.error);
  const inv = await stranger.from("director_invites").select("id");
  check("Ordinary user CANNOT list director invites", (inv.data ?? []).length === 0);

  console.log("\nPlatform admin flow (temporary test admin):\n");

  // Temporarily promote a throwaway user to platform admin via service role.
  const { client: platAdmin, uid: platUid } = await signUp("owner");
  const promo = await svc
    .from("platform_admins")
    .insert({ user_id: platUid, email: `plat-owner-${stamp}@test.dev` });
  if (promo.error) throw new Error(`promote: ${promo.error.message}`);

  const { data: code, error: codeErr } = await platAdmin.rpc(
    "create_director_invite",
    { p_note: "Туршилтын цэцэрлэг" },
  );
  check("Platform admin CAN mint a director code", !codeErr && !!code);

  // A director uses that code — kindergarten created as 'trial'.
  const { client: director } = await signUp("director");
  const { data: kgId, error: kgErr } = await director.rpc("create_kindergarten", {
    p_code: code,
    p_name: "Жинхэнэ цэцэрлэг",
    p_admin_name: "Захирал",
  });
  check("Director with a valid code CAN create a kindergarten", !kgErr && !!kgId);

  const reuse = await signUp("director2");
  const reused = await reuse.client.rpc("create_kindergarten", {
    p_code: code,
    p_name: "Дахин",
    p_admin_name: "Х",
  });
  check("A director code CANNOT be reused", !!reused.error);

  // Overview shows the new kindergarten with counts.
  const { data: rows } = await platAdmin.rpc("platform_overview");
  const row = (rows ?? []).find((r) => r.id === kgId);
  check("Overview lists the new kindergarten (status=trial)", row?.status === "trial");

  // Suspend → the kindergarten's own admin can still auth but app blocks; at
  // DB level we just verify the status actually changed.
  await platAdmin.rpc("set_kindergarten_status", {
    p_kindergarten_id: kgId,
    p_status: "suspended",
  });
  const { data: kgRow } = await director
    .from("kindergartens")
    .select("status")
    .eq("id", kgId)
    .single();
  check("Suspend works (director sees status=suspended)", kgRow?.status === "suspended");

  const demote = await director.rpc("set_kindergarten_status", {
    p_kindergarten_id: kgId,
    p_status: "active",
  });
  check("A kindergarten admin CANNOT change their own status", !!demote.error);

  // Cleanup: delete the test kindergarten via platform power, then demote.
  const del = await platAdmin.rpc("delete_kindergarten", {
    p_kindergarten_id: kgId,
  });
  check("Platform admin CAN delete a kindergarten", !del.error);
  await svc.from("platform_admins").delete().eq("user_id", platUid);

  console.log(
    failures === 0 ? "\n✅ All platform checks passed." : `\n❌ ${failures} check(s) FAILED.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTest run error:", e.message);
  process.exit(1);
});
