# Decision log

Running record of choices we make and why. Newest at the bottom of each phase.

## Phase 0 — Setup (2026-07-02)

- **Framework:** Next.js 16 (App Router, TypeScript, `src/` dir), scaffolded via
  `create-next-app`. Web-first, responsive, will become an installable PWA.
- **i18n:** Typed dictionary (`src/locales/mn.ts` + `getDictionary()`), NOT next-intl.
  Reason: single default locale (`mn`), zero runtime cost / tiny bundle, all strings in
  one file the native speaker reviews. English can be added later as `en.ts` without
  changing component code. No `/mn/` URL prefixes.
- **Font:** Inter with `cyrillic` subset (replaced default Geist). Reason: Geist has poor
  Cyrillic coverage; the UI is Mongolian Cyrillic from day one.
- **UI components:** Plain handmade Tailwind primitives (`components/ui/`), NOT shadcn/ui.
  Reason: smallest bundle, full control, brutally simple — best for slow internet and
  non-techy users. Big tap targets by default.
- **Supabase:** Hosted project (free tier). Clients via `@supabase/ssr` (browser +
  server). Anon key in client, service-role key server-only. RLS to be added with each
  table starting Phase 1.
- **Theme:** Light only for the pilot (predictable, simplest for teachers/parents).
- **Package manager:** npm (pnpm not installed on the dev machine).
- **Image uploads:** `browser-image-compression` installed now; compress client-side
  before every upload (wired up in Phase 3).

### Deferred (not built now, but architecture must not block them)
Monthly PDF summaries · teacher activity scores/leaderboard · QPay tips ·
push notifications · React Native app · photo cleanup job · billing (QPay/SocialPay).

## Phase 1 — Auth, roles, tenant (2026-07-02)

- **Auth method:** email + password (Supabase Auth). No phone/SMS — SMS needs a paid
  Mongolian gateway; email is free and most parents have Gmail. Can add phone later.
- **Onboarding:** two paths from `/onboarding`.
  1. *Director self-serve* → `create_kindergarten()` RPC makes the kindergarten + admin
     profile. This is also the real SaaS signup flow.
  2. *Teacher/parent* → `redeem_invite(code)` RPC creates their profile and the correct
     link (parent→child or teacher→class).
- **Invites:** admin generates an 8-char code (no ambiguous chars) via `create_invite()`,
  shares it however they like (Messenger). Chosen over SMS invites for zero cost.
- **Profiles are RPC-only:** no INSERT policy on `profiles`; they can only be created by
  the SECURITY DEFINER RPCs above. This prevents a user from forging a role/tenant.
- **RLS helper functions** (`current_kindergarten_id()`, `is_admin()`,
  `is_teacher_of_child()`, `is_parent_of_child()`) are SECURITY DEFINER so profile
  policies don't recurse and policies stay readable.
- **The core child rule:** `children` SELECT = admin (whole kindergarten) OR teacher of
  that child's class OR linked parent. Everything else denies by default.
- **Auth runs client-side** (browser Supabase client sets the session cookie); the
  server reads it. `src/proxy.ts` refreshes the session on every request.
- **Next 16 note:** the `middleware` file convention is deprecated → we use `proxy.ts`
  with an exported `proxy()` function (per node_modules/next docs).
- **Type generation deferred:** hand-written types in `src/types/models.ts` for now;
  Supabase queries are cast. Regenerate with the CLI once it's authenticated.
- **RLS proof:** `npm run test:rls` signs up real users and asserts a parent can't see
  another child, a teacher can't see another class, and tenants are isolated.

## Phase 2 — Attendance (Ирц) (2026-07-02)

- **Model:** `attendance_records`, one row per child per day (`unique (child_id, date)`),
  status present/absent. Saving a day is an **upsert**, so re-saving edits in place.
- **Teacher UX (<60s):** everyone defaults to Ирсэн (present); the teacher taps only the
  absentees and hits one sticky Save (bulk upsert). Class picker skipped if they teach one.
- **Dates:** Asia/Ulaanbaatar is UTC+8 with no DST, so `lib/date.ts` shifts a fixed offset
  instead of pulling in a timezone library (smaller bundle).
- **Absence alerts → a real notifications table** (chosen over passive history for child-
  safety: a parent should know if their child never arrived). Built general-purpose
  (`notifications` with `type`), so Phases 4–6 (incidents, announcements, messages) reuse it.
  - **Text is not stored in the DB** — only `type` + `child_id` + `event_date`. The UI
    renders the Mongolian message from the dictionary, keeping strings translatable.
  - **Logic lives in the DB:** a SECURITY DEFINER trigger on `attendance_records` creates an
    alert for each linked parent when a child is marked absent, and deletes it if the day is
    corrected to present. A partial unique index makes it idempotent (no duplicate spam).
  - **RLS:** you only ever read/mark-read your OWN notifications; clients cannot INSERT them
    (only the trigger can), so alerts can't be forged.
- **Attendance RLS:** read = admin / the class's teacher / the child's parent; write =
  admin or the child's teacher only. Parents can never write attendance.
- **Proof:** `npm run test:phase2` asserts teacher-scoped writes, the absence→alert
  pipeline, alert clearing on correction, and that parents can't read/forge attendance.

## Phase 3 — Daily digest (Өдрийн тойм) + Storage (2026-07-02)

- **Model:** `daily_digests`, one per class per day (`unique (class_id, date)`), upsert.
  Fields: mood (great/good/calm/tired), note, and two photo *paths* (not the images).
- **Photos → private Storage bucket `digest-photos`.** Never public. Object paths are
  `"{class_id}/{date}/{kind}-{ts}.jpg"`; the app hands out short-lived **signed URLs**.
  - **Storage RLS mirrors table RLS** via two SECURITY DEFINER helpers keyed on the
    class_id in the path: `can_write_class()` (teacher/admin) gates upload/replace/delete;
    `can_access_class()` (teacher/admin/parent-in-class) gates read/signed-URL.
- **Client-side compression** (`browser-image-compression`): ~1 MB / 1280px max before
  upload — never full size, for slow connections and low storage cost.
- **Read receipts → generic `read_receipts`** (target_type digest/incident/announcement)
  so Phases 4 & 6 reuse it. Parents tap **Үзсэн** (explicit confirmation the director can
  see); teachers/admins can read receipts in their kindergarten, parents only their own.
- **Photo consent:** enforced as teacher guidance; group-photo access stays class-wide
  (per-child face handling is out of scope for the pilot).
- **Proof:** `npm run test:phase3` asserts digest RLS, receipts, and — importantly — the
  Storage bucket policies (right people upload/read, everyone else blocked).

## Phase 3.5 — Platform layer (SaaS owner) (2026-07-02)

Rework prompted by a product review: the operator had no place in the system and
anyone could self-register a kindergarten.

- **`platform_admins`** — the SaaS owner sits ABOVE all tenants. Rows are added only via
  SQL (no API insert path); bootstrap grants 4lskitta@gmail.com. `is_platform_admin()`
  gates all platform RPCs in the database, not the UI.
- **Director signup is gated.** `create_kindergarten` now requires a single-use
  **director code** from `director_invites` (platform-level, mintable only by the owner).
  Same invite-code UX as teachers/parents — one consistent mental model, no SMS/email infra.
- **Commercial state on `kindergartens`:** `status` trial/active/suspended +
  `trial_ends_at` (creation + 30 days) + `notes`. **Manual control** at pilot scale —
  the owner flips statuses by hand (relationship business), no auto-suspend.
- **Suspension blocks everyone** (admin, teachers, parents) with a polite Mongolian page
  (`/suspended`); enforced in `requireProfile`, data untouched. This is app-level, not
  RLS-level — subscription gating is a business rule, not a privacy boundary.
- **Privacy stance for the pitch:** the platform owner sees **aggregate counts only**
  (`platform_overview()` returns numbers) — never children's names, photos, or messages.
- **`/platform` dashboard:** kindergarten list w/ counts + status controls + delete
  (cleanup of test tenants), director-code generator.
- **Tests now need `SUPABASE_SERVICE_ROLE_KEY`** in `.env.local` to mint director codes
  (trusted server context). `npm run test:platform` proves the gating: no code = no
  kindergarten; ordinary users can't mint codes/see overview; codes are single-use;
  a kindergarten admin can't change their own subscription status.

## Phase 4 — Incident pings (2026-07-03)

- **Templates live in the DB** (`incident_templates`), not the dictionary: they're
  content, not UI chrome. Built-ins ship with `kindergarten_id NULL` (visible to all);
  admins can add per-kindergarten custom ones later. 8 Mongolian built-ins seeded.
- **`incident_pings`** snapshot the template text (`template_label`) so history stays
  correct even if a template is edited/deleted later.
- **Privacy rule (stricter than digests):** an incident is visible ONLY to that child's
  parents + their teacher + admin. A *classmate's* parent sees nothing — enforced by
  new `can_write_child()` / `can_access_child()` helpers used by both table RLS and the
  new **private `incident-photos` bucket** (paths = `{child_id}/...`).
- **Notifications:** `notifications.type` extended with `'incident'`; a trigger on
  insert alerts each linked parent (same DB-side pattern as absences). The parent
  dashboard banner now renders both alert types.
- **Read receipts** reuse `read_receipts` with `target_type='incident'` via a
  generalized `markTargetSeen()` action (announcements will reuse it in Phase 6).
- **Proof:** `npm run test:phase4` — the key case has two children in the SAME class
  with different parents, asserting the classmate's parent can neither read the incident
  nor sign its photo URL; plus teacher scoping, no parent writes, notification fan-out.

## Phase 5 — Messaging (Зурвас) (2026-07-03)

- **Threads are (teacher, parent, child)** — every conversation has child context, and
  a parent with 2 kids (or a teacher↔parent pair with siblings) gets separate threads.
  No group chats.
- **Thread creation only via `get_or_create_thread()` RPC**, which validates the pairing
  in the DB: caller is a participant, parent is linked to the child, teacher teaches the
  child's class. Unique constraint = re-opening returns the same thread.
- **Messages are immutable** (no UPDATE/DELETE policies): proper records, nobody can
  rewrite history. Read-marking goes through `mark_thread_read()` RPC instead.
  Sender identity can't be spoofed (`sender_id = auth.uid()` in the INSERT policy).
- **Counterpart visibility:** new `is_message_counterpart()` policy lets a teacher see
  names of their class's parents and vice versa — the minimum needed to pick a person
  to message. Teachers also gained SELECT on their class's parent↔child links.
- **No websockets:** the chat polls (`router.refresh()` every 8s) + optimistic append
  on send. Simple, free-tier friendly, fine at pilot scale; Supabase Realtime can be
  swapped in later without schema changes.
- **Unread badges** come straight from `messages.read_at` via `count_unread_messages()`
  — messaging does NOT create `notifications` rows (would double-track state).
- **Proof:** `npm run test:phase5` — pairing validation (wrong child / wrong teacher /
  third party rejected), outsider read/write blocked, spoofed sender blocked, message
  immutability, unread count + mark-read.

## Phase 5.5 — Brightwheel-style activity model (2026-07-03)

Rework prompted by a UX review: teachers are tired; three separate flows (digest /
incident / attendance) were three things to learn. We copied Brightwheel's proven
structure instead of inventing our own.

- **One `activities` table, one row per child** (types: photo, meal, nap, note,
  incident). Multi-select posting fans out client-side in a single INSERT (grouped by
  `batch_id`); the per-row RLS `WITH CHECK` rejects a whole batch if any child isn't
  the teacher's. Replaces `daily_digests` + `incident_pings` (dropped; no real data).
- **Privacy falls out of the structure:** every row is child-scoped
  (`can_access_child`), so "a parent sees only their own child's timeline" and
  "incidents are private" are the same rule — no special cases.
- **Teacher UX = one gesture:** home is a room view (initial-avatars + today's
  attendance dots); a single **+ Бүртгэх** button → type → children (Бүгд) → note/photo
  → save. Attendance keeps its dedicated 60-second flow (absence-alert pipeline).
- **Photo consent enforced in the flow:** for group photos (type=photo), non-consenting
  children are unselectable and excluded from "Бүгд".
- **Photos:** routine types = ONE upload to the class bucket (shared by the batch);
  incidents = a private copy per child in `incident-photos`. Bucket id `digest-photos`
  kept (renaming would orphan tested policies) but code calls it `CLASS_BUCKET`.
- **Parent home = child timeline** grouped by day (replaces digest feed + incidents
  pages). Үзсэн receipts only on incident cards (+ announcements in Phase 6).
- **Avatars:** colored initials for now; profile photos deferred.
- **Tests:** `test:activities` replaces the digest/incident suites — fan-out visibility
  (each parent sees exactly their child's row), batch smuggling rejected, classmate
  incident privacy, notification fan-out, both buckets.

## Phase 6 — Announcements + PWA (2026-07-04)

- **`announcements`:** kindergarten-wide posts; read by every member (teachers AND
  parents), written only by the admin. No notifications-table rows — unread ones are
  simply highlighted at the top of the parent home / teacher room until Үзсэн.
- **Read receipts** reuse `read_receipts` (`target_type='announcement'`, reserved since
  0003). The admin's announcements page shows a ✓ X/Y read count per post (Y = parents
  in the kindergarten).
- **PWA:** `src/app/manifest.ts` (Next 16 convention → `/manifest.webmanifest`),
  standalone display, `lang: mn`, sky-500 theme. Icons generated by
  `scripts/generate-icons.mjs` (sharp, dev-only) — 192/512 + maskable + apple-touch
  (iOS ignores the manifest; `appleWebApp` metadata covers it). Parents can now
  "Add to Home Screen" and get an app-like experience.
- **Global `loading.tsx`:** spinner + Mongolian text during route transitions —
  meaningful feedback on slow connections.
- **Proof:** `npm run test:phase6` — admin-only posting, kindergarten-wide reads,
  cross-tenant isolation, receipts + admin read-count.

**Pilot feature set complete (Phases 0–6).** Remaining before onboarding a real
kindergarten: Mongolian string review by the native speaker, deploy to Vercel,
re-enable email confirmation, and a manual walkthrough on a real Android phone.

## Phase 7a — Professional polish: navigation + admin management (2026-07-04)

UX review against Brightwheel/HiMama identified 4 blocks (A nav, B teacher speed,
C smoothness, D admin CRUD). Built A+D first per user choice; B and C remain.

- **Bottom tab bar** (`BottomNav`, rendered by role layouts): teacher 🏠Анги/💬/👤,
  parent 🏠Нүүр/💬/👤, admin 🏠/📣Зарлал/👤. Shown only on tab-ROOT screens
  (usePathname check) — detail flows (compose, chat, attendance) keep full-height
  layouts like real chat/camera apps. Teacher's + button became a FAB above the bar.
- **`/profile` page** (all roles + platform admin): identity card (avatar, role,
  kindergarten, email), edit own name (profiles_update_own RLS), change password
  (supabase.auth.updateUser), logout. Apps without a profile area read as prototypes.
- **Admin management (no migration needed** — the `for all` admin RLS policies from
  0001 already covered update/delete): rename/delete classes (delete blocked by FK
  restrict while children exist, surfaced in Mongolian), edit child (name / move
  class / photo consent), view + unlink linked parents, delete child (cascades),
  revoke UNUSED invites (used ones kept as audit trail). Bottom-sheet edit dialogs.
- Onboarding screens also gained a logout button (was a dead end).

## Phase 7b — Teacher speed (2026-07-04)

- **Tap-to-mark attendance on the room view:** tapping a child card toggles
  Ирсэн ↔ Ирээгүй optimistically (rolls back on failure) via the same upsert
  action as the bulk flow, so the absence-alert trigger still fires/clears.
  The bulk Ирц screen remains for the morning sweep.
- **Бүгд preselected** when the teacher picks Хоол or Унтлага (they're almost
  always whole-class) — one less tap on the two most common posts.
- **Most-used templates float to the top:** the compose page counts this
  teacher's last 100 incident posts and sorts templates by personal usage.
- **Multi-photo posts (≤5):** `activities.photo_path` → `photo_paths text[]`
  (migration 0009). Routine posts upload each photo once to the class bucket;
  incidents copy each photo per child folder. Parent timeline renders a photo
  grid (1 = full width, 2+ = squares).

## Phase 7c — Smoothness (2026-07-04)

- **Thumbnails:** every upload now also stores a ~320px `-thumb.jpg` next to the
  full image (same bucket → same RLS). The timeline loads thumbs (a few KB);
  tapping opens a fullscreen `PhotoViewer` that fetches the full image only
  then. Old photos without thumbs fall back to the full image. THE win on slow
  Mongolian mobile internet.
- **Realtime chat:** `messages` added to the `supabase_realtime` publication
  (migration 0010); the chat subscribes to INSERTs on its thread (RLS still
  filters delivery), marks incoming as read while open, and keeps a 30s poll
  only as a websocket-drop fallback (was 8s polling).
- **Skeleton loaders** for the teacher room and parent timeline (route-level
  loading.tsx) — perceived speed while data loads.
- **Save toast:** after logging an activity the teacher lands back on the room
  with a "✓ Хадгалагдлаа" pill (via `?saved=1`, self-clearing).
- **Relative dates:** timeline headers, attendance history, and thread list say
  Өнөөдөр/Өчигдөр for the two most recent days.

## Phase 7d — Warm brand redesign + information-first dashboards (2026-07-04)

Prompted by "it looks too plain to sell." Research: Brightwheel/Famly/director-
dashboard patterns. Diagnosis: (1) no visual identity, (2) dashboards were
button lists instead of information, (3) no per-type visual language.

- **Identity: "warm & sunny"** (user's pick). Custom `brand` orange scale
  (Tailwind v4 @theme tokens) + stone neutrals replacing sky/slate everywhere;
  regenerated PWA icons + manifest/theme colors to match; platform "trial"
  badge moved to violet to avoid clashing with brand orange.
- **Per-type color language:** timeline chips — 📷 violet, 🍚 orange, 😴 indigo,
  📝 teal, ⚠️ amber. Feeds became scannable at a glance.
- **Parent home leads with the child:** gradient hero card (initial-avatar,
  class, today's Ирсэн/Ирээгүй/Тэмдэглээгүй badge, 30-day attendance %) linking
  to history. Quick-action grid removed (tab bar covers messages; a badge
  shortcut appears only when unread > 0).
- **Teacher room leads with today:** present/absent/unmarked stat chips + a
  present-ratio per class section header.
- **Admin leads with the morning numbers:** children/teachers/parents stat
  tiles + today's attendance per class with progress bars — the "director
  dashboard" from the research, built from existing data (no schema change).
- Friendly EmptyState component, button press animation, gradient landing/login.

## Phase 8a — Bulk parent onboarding (2026-07-04)

Problem: registering 90 children + sharing 90 codes one-by-one is a nightmare;
a single class-wide code can't authorize "this parent ↔ this child".

- **Invites are now multi-use** (`max_uses`/`use_count`; redeemed rows
  backfilled as exhausted). `redeem_invite` consumes one use.
- **Every child gets a standing parent code automatically** (DB trigger on
  children INSERT): `auto=true`, 2 uses (both parents), 90-day expiry.
  Existing children backfilled. Leak safety: admin sees linked parents per
  child and can unlink; codes expire.
- **Bulk add children:** paste one name per line (≤60/batch, deduped) →
  whole class created, codes included, in one action.
- **`/admin/codes`:** per-class code table with one-tap "copy all" —
  emits app URL + `Name: CODE` lines, ready to paste into the class's
  existing Facebook group or print as slips. Exhausted codes show ✓.
- Manual invites list now excludes auto codes. Onboarding a 90-child school:
  paste 3 name lists, share 3 code tables.

Tips (parent→teacher): built in Phase 8b (below).

## Phase 8b — Rebrand to Нахиа + Appreciation/tips (2026-07-07)

- **Brand: Нахиа** ("sprout/bud"). `appName` → Нахиа (drives PWA name + tab
  title + manifest automatically). Icon redrawn as a white sprout on brand
  orange; landing/login emoji → 🌱. Domain/support email TBD by user.
- **Appreciation (Талархал) — ANONYMOUS, school-pooled ledger.** Reworked from a
  first draft (direct teacher QR) after the user flagged that direct/instant
  transfers reveal the sender → a teacher could give unequal care based on tips.
  Anonymity requires a middle-holder, so the design became:
  - Parents pay the **school's** QR (their own bank) and DECLARE the amount in
    the app. `kindergartens.tips_enabled` (admin toggle) + `tip_qr_path` +
    `tip_note`; private `tip-qr` bucket (`{kg_id}/qr.jpg`, write=admin,
    read=any kg member).
  - `tips` ledger: one row per declaration. A BEFORE-INSERT trigger stamps the
    current Ulaanbaatar month so it can't be backdated. RLS: parent inserts own
    for a teacher of their child's class (`is_message_counterpart`); parent
    reads/deletes ONLY their own rows; **teachers/admins can't read raw rows at
    all**.
  - Aggregates via SECURITY DEFINER RPCs: `teacher_tip_totals()` returns the
    teacher's totals for **CLOSED months only** (current month hidden → no
    timing inference, no names); `admin_tip_totals()` gives the director
    per-teacher monthly totals to pay out (also no parent names).
  - **Anti-skim:** the teacher's month-end total is the check on the director —
    she sees what parents declared for her, so silent skimming is visible. The
    honest limit (declarations ≠ bank-verified receipts) is the reason to
    eventually graduate to platform/QPay escrow.
  - Parent UX: 💛 Талархал in the chat header → modal with the "what/why/it's
    anonymous & monthly" copy, the school QR, an amount field, and their own
    running this-month total (withdrawable). Teacher UX: Профайл shows
    "Миний талархал" closed-month totals + the anonymity explanation.
- **Deploy nuance:** 0012 changes queries on EXISTING pages (admin reads
  tips fields; chat reads school QR), so run the migration BEFORE deploying.
  `test:tips` verifies toggle/QR gating, cross-class declaration blocking,
  teacher raw-row invisibility, current-month hiding + closed-month reveal.

## Wave 1 — "The caring school" (2026-07-08)

Feature research vs Brightwheel/Famly/Kinderpedia. Three waves planned:
1) care data features, 2) web push, 3) marketing landing. This is wave 1.

- **Child health/safety info** on `children` (birthday, allergies,
  medical_notes, emergency_phone). Parents maintain it via the
  `update_child_health` RPC (a targeted door — children UPDATE stays admin-only
  so parents can't rename/move a child). Teachers see an ⚠️ allergy line right
  on the room card (visible while serving food); 🎂 birthday banners on the
  teacher room + parent home (month-day match, UB time). Parent hero card now
  links to `/parent/child/[id]` (health form + attendance link).
- **Events (Үйл явдал) + RSVP:** `events` (admin-write, member-read) +
  `event_rsvps` (self-upsert, unique per person; admin reads all for counts).
  Shared `/events` view for teachers+parents with Ирнэ/Ирэхгүй buttons;
  `/admin/events` manages + shows counts. Past events dim; 14-day lookback.
- **Weekly menu (Хоолны цэс):** `menus` one row per day (admin-write,
  member-read, unique kg+date). `/admin/menu` = Mon–Sat editors for the current
  UB week (empty = hidden); shared `/menu` shows the week, today highlighted.
- **Photo gallery `/parent/gallery`:** 3-col grid of the child's photos from
  existing activities (deduped shared class photos), thumbs + fullscreen viewer.
  No migration needed.
- Quick-access rows: parent home (Үйл явдал/Цэс/Цомог), teacher room
  (Үйл явдал/Цэс), admin home (manage links).
- **Deploy AFTER migration 0013** (teacher/parent home queries now select the
  new children columns). `test:wave1` covers health-RPC authorization, event +
  RSVP + menu RLS, and cross-tenant isolation.

## Wave 2 — Web push notifications (2026-07-08)

- **Stack:** VAPID keys (public in NEXT_PUBLIC_*, private server-only; set in
  .env.local + Vercel prod/preview), `web-push` lib, `public/sw.js` service
  worker (show notification + focus/open the target URL on click).
- **`push_subscriptions`** (migration 0014): endpoint-unique rows per device;
  RLS strictly self-service. Subscribing happens in `PushManager` (mounted on
  parent home + teacher room): silent re-sync if permission already granted,
  otherwise a small dismissible 🔔 card (permission request needs a gesture).
- **Sending is server-side** (`lib/push.ts`): reads the RECIPIENTS'
  subscriptions via a service-role client (`lib/supabase/admin.ts`, guarded by
  `import "server-only"` — first use of the service key in the app; used only
  for this infra read, never for tenant data on behalf of a user). Failures
  never break the triggering action; 404/410 subscriptions are pruned.
  SUPABASE_SERVICE_ROLE_KEY added to Vercel env for this.
- **Triggers wired:** absence (only NEWLY-absent per day — corrections/re-saves
  don't re-push; tagged per child+date), incident (activity insert moved from
  client to `logActivities` server action), message (`sendMessage` server
  action, thread-tagged so messages replace instead of stack), announcement
  (all kg members except the author). All texts from the dictionary.
- iOS requires the installed PWA (16.4+); Android Chrome works out of the box.

## Wave 3 — Marketing landing (2026-07-08)

- `/` (logged-out) is now a real product page in Mongolian: hero (sprout mark,
  tagline, "Танилцуулга хүсэх" mailto CTA + login), who-it's-for, 6 feature
  cards, a dark privacy section (the RLS story in plain words), 3 getting-
  started steps, pricing card (₮200,000/сар, 1 month free), contact, footer.
  All copy in mn.ts (landing.*). Contact email is the personal gmail until the
  dedicated support address exists. Signed-in users still route straight to
  their role home.

## Wave 4 — Pre-pilot blockers (2026-09-22)

Prompted by a full pre-sales audit before visiting a real kindergarten. Four
items: two that would have broken a live pilot, two that sell the director.

- **Password reset (the real blocker).** There was no `resetPasswordForEmail`
  anywhere — a parent who forgot their password was locked out permanently.
  Now: "Нууц үгээ мартсан уу?" on `/login` → Supabase mails a link →
  `/auth/callback` (a Route Handler, so it can write cookies) exchanges the
  one-time `code` for a session → `/reset` takes the new password. The callback
  only ever redirects to an in-app path, and the "link sent" screen is shown
  even on error so the app never reveals which addresses are registered.
  **Requires**: `/auth/callback` added to Supabase → Authentication → URL
  Configuration → Redirect URLs, for BOTH localhost and the production domain.
- **Email confirmation is now handled either way.** `signUp` previously routed
  to `/` unconditionally; if confirmation is switched on in Supabase, that meant
  a silent dead end. Now a signup that returns no session shows an "и-мэйлээ
  баталгаажуулна уу" screen. Recommendation for the pilot: keep confirmation ON
  in production (a real address is what makes password reset work at all), and
  OFF locally so the test scripts keep running.
- **Absence notices (Чөлөө) — migration 0015.** Information only flowed one way
  (teacher marks absent → parent alerted), so "маргааш ирэхгүй" stayed in
  Messenger — and a habit that stays in Messenger keeps Messenger alive.
  `absence_notices` (one row per child per day, upsert to edit) with reason
  sick/family/travel/other + optional note.
  - **RLS reuses the attendance three-way rule** for reads (admin / the child's
    teacher / the child's parent), but writes are **parent-only** (plus admin,
    for when a parent phones the office). A teacher recording an absence is what
    `attendance_records` is for, so teachers deliberately cannot write here.
  - A BEFORE trigger refuses backdating (same reasoning as the tips period
    stamp) — a notice is a heads-up, not a way to rewrite attendance history.
  - No `notifications` row: teachers have no alert list UI, so the notice
    surfaces where they already look — a morning banner + a 🚫 line on the room
    card — plus a web push at the moment it is filed.
  - **It pre-fills the morning sweep:** on the bulk Ирц screen a child with a
    notice starts as Ирээгүй with the reason underneath, so the teacher confirms
    instead of typing. An already-saved record still wins.
  - Parent entry point is a full-width button on the home screen, above the
    fold — it has to be faster than opening Messenger.
  - `npm run test:absence` proves: own-child-only filing, classmate's parent
    blocked on read AND write, teacher-of-another-class blind, teachers can't
    write, backdating refused, upsert edits in place, cross-tenant isolation.
- **Monthly attendance report `/admin/reports`.** No migration — it is built
  from `attendance_records`, which admin RLS already scopes to the whole
  kindergarten. Per class: present/absent/% per child plus a class total, month
  arrows (no future months), print view (`@media print` drops the app chrome)
  and a CSV download with a BOM so Excel opens Cyrillic correctly. This is what
  the director hands upward at month end — the reason to keep paying after the
  free month.

**Deploy order:** run migration 0015 BEFORE deploying — the teacher room and the
bulk attendance screen both query `absence_notices` on load.

## Wave 5 — Business model review + activation and archiving (2026-10-08)

Prompted by reconsidering how to charge. Two models were weighed: the existing
kindergarten subscription, and charging parents ₮30–50k directly with only
paying children added, plus teacher pay by headcount.

- **Decision: stay B2B — the kindergarten subscribes.** Charging parents
  directly was rejected because *partial class coverage breaks the product*:
  the teacher would still need Messenger for non-paying children, so Нахиа adds
  work instead of removing it; group photos would contain children whose
  parents never consented; and allergy warnings and absence alerts would cover
  only some of the class, which no director can defend after an incident. The
  real insight in the idea — parents will pay, the director's budget is the
  bottleneck — is better served by the school collecting, since **it already has
  a billing relationship with every parent and we do not**.
- **Teacher pay by headcount: rejected outright.** "Work alone, earn more"
  financially rewards understaffing against regulated child:staff ratios; it
  puts the platform between a director and her staff, undermining the buyer;
  and it makes us a payroll business. Appreciation (0012) already gives teachers
  upside, anonymously, with the director controlling payout.
- **Pricing: bands proposed, not yet implemented.** Flat ₮200,000 prices out a
  30-child kindergarten and undercharges a 200-child one. Proposed Бага ≤40 /
  Дунд 41–100 / Том 101+, plus annual prepay at 10 months for 12. Numbers are
  the owner's call; `mn.ts` still says flat ₮200,000.
- **Parent activation is the metric that decides a pilot.** Нахиа is worth
  nothing to a family that never joined, and nobody could see that number. The
  admin dashboard now leads with `joined / total`, a per-class breakdown so the
  director knows which class to chase, and a shortcut to the codes table. Built
  from existing data (`parent_child_links` vs `children`) — no new queries.
- **Archive children instead of deleting them (migration 0016).** DELETE
  cascades through attendance, activities and absence notices — destroying the
  history the director reports upward. `children.active` + `archived_at` keeps
  the record and removes the child from day-to-day screens.
  - **No RLS change:** the admin's `for all` policy already covers the update
    and `children_select` is untouched, so an archived child stays readable by
    exactly the same people. Filtering is an application concern:
    teacher room / Ирц / Бүртгэх / parent codes / Чөлөө show active only; the
    **monthly report includes a leaver for the months they were present** (a
    child is listed if `active` OR they have attendance in that period, so past
    leavers do not clutter later months); a parent's own view is unchanged.
  - Delete still exists for genuine mistakes, demoted to a quiet text link.
- Still open, roughly in order: a monthly director digest (the renewal
  argument), privacy policy + terms pages, class rollover for September, and
  **a tested backup/restore** — Supabase's free tier has no PITR, and an
  untested backup is not a backup.

**Deploy order:** run migration 0016 BEFORE merging to `main` — `main`
auto-deploys, and the teacher room, admin dashboard and report all select
`children.active` on load.

### Wave 5b — pricing, rollover, legal, digest, backups (same branch)

- **Pricing is now by size** (owner's call to set it by child count): Бага ≤40
  ₮120,000 · Дунд 41–100 ₮240,000 · Том 101+ ₮420,000, plus annual prepay at 10
  months for 12. A 30-child kindergarten can now say yes, and a 200-child one is
  no longer getting a volume discount by accident.
- **Class rollover (`/admin/rollover`).** Every September 90 children move up a
  class; that was 90 manual edits. One action per class moves all its *active*
  children to a chosen class, or graduates them — graduating **archives** rather
  than deletes, so years of attendance stay in the reports. No migration: it
  reuses `children.active` from 0016.
- **Privacy policy + terms (`/privacy`, `/terms`).** We store photographs of
  children and sell to institutions; "we don't have one" is a bad answer in a
  director's office. Reachable without an account, linked in the landing footer,
  and the text lives in `mn.ts` like every other string. **Not reviewed by a
  lawyer** — it is an honest description of what the system actually does, and
  should be checked before it is relied on commercially.
- **Monthly summary on `/admin/reports`** — attendance %, parent activation,
  teacher posts, photos, announcements. Posts are counted by `batch_id`, not by
  row, because one teacher post fans out to a row per child.
  - **Messages are deliberately absent.** `messages_select` is participant-only,
    so not even the director can read a teacher↔parent conversation. Rather than
    hide the gap, the page states it — a limitation that is really a promise.
- **Backups (`npm run backup`, `docs/backup.md`).** Every table to JSON plus a
  storage inventory (`--photos` downloads the images), written to a git-ignored
  `backups/` folder because it contains children's names and photographs. The
  table order in the script is the restore order, so foreign keys resolve.
  Schema is recovered by re-running the migrations; **auth users are not
  exported**, so a full rebuild means re-issuing invite codes.
  - The honest framing in the doc: *an untested backup is not a backup*. The
    restore rehearsal on a second project is the step that must happen before
    the first paying customer.
