# Launch runbook — nahia.net

Everything between "I own a domain" and "a director can use this in front of
me". Tick the boxes in order; each phase depends on the one above it.

Registrar: **お名前.com (onamae.com)** — the control panel is in Japanese.
Hosting: **Vercel** (the app) + **Supabase** (database, auth, storage).

---

## Do you need a server?

No. You already have one — two, in fact, both managed:

| What | Who runs it | What it does |
| --- | --- | --- |
| The app | Vercel | Serves every page, runs the server actions |
| The data | Supabase | Postgres + RLS, auth, photo storage |
| The name | onamae.com → Vercel DNS | Points `nahia.net` at Vercel |

A domain is only a *name*. Nothing extra to install, rent or maintain.

---

## Phase 0 — Deploy Wave 4 (migration 0015 is already run)

This repo has **no git remote**, so `git push` does nothing. Deploys go through
the Vercel CLI.

- [ ] `npx vercel login` (the stored token has expired)
- [ ] `npx vercel --prod`
- [ ] Open the `.vercel.app` URL and check: teacher room loads, bulk Ирц loads,
      `/admin/reports` shows a table, `/parent/absence` saves a notice.

If the teacher room errors, 0015 did not apply — check the SQL Editor output.

---

## Phase 1 — お名前.com: the two traps

- [ ] **Check your inbox for an onamae verification email** and click the link.
      ICANN requires the registrant address to be verified; onamae *suspends the
      domain* if you ignore it. A suspended domain resolves nowhere no matter
      how perfectly the DNS is set. If "it is not set" persists, suspect this
      first.
- [ ] **Turn off Whois代行 conflicts / confirm the domain is active** under
      ドメイン → ドメイン機能一覧.

A freshly bought domain has no DNS records at all — "not set" is the normal
state until you do Phase 2. Nothing is broken.

---

## Phase 2 — Point nahia.net at Vercel

Two ways. **Use the nameserver route**: it puts every record (website *and*
email) in one place, and Vercel issues the SSL certificate automatically.

### Recommended: hand DNS to Vercel

1. [ ] onamae.com → log in → **ドメイン** tab → **ドメイン機能一覧**
2. [ ] **ネームサーバーの変更** (change nameservers)
3. [ ] Tick `nahia.net`, choose the **他のネームサーバーを利用** tab
       (use other nameservers)
4. [ ] Enter:
       - `ns1.vercel-dns.com`
       - `ns2.vercel-dns.com`
5. [ ] **確認画面へ進む** → **設定する**

Menu labels shift slightly between onamae redesigns; look for
ネームサーバー (nameserver) and 変更 (change).

### Alternative: keep DNS at onamae

Only if the nameserver change fails. onamae → **DNS設定/転送設定** → add the
exact records Vercel shows you in Phase 3 (an A record for the apex, a CNAME
for `www`). **Copy Vercel's values from the dashboard** — do not reuse an IP
address found in a blog post, they change.

> **Timing:** nameserver changes can take up to 24–48 hours to propagate
> (usually under an hour). Do this *now*, not the night before a visit.

---

## Phase 3 — Add the domain in Vercel

1. [ ] Vercel → project `tsetserleg` → **Settings → Domains**
2. [ ] Add `nahia.net`
3. [ ] Add `www.nahia.net` (let Vercel redirect it to the apex)
4. [ ] Wait. It will say *Invalid Configuration* until DNS propagates, then flip
       to *Valid* on its own and issue SSL.
5. [ ] Confirm `https://nahia.net` loads the Mongolian landing page.

Nothing in the code hardcodes a domain — the login links, the password-reset
link and the `/admin/codes` "copy all" text all read the current origin. The
switch needs no code change.

---

## Phase 4 — Email, which is the real blocker

Supabase's built-in email sender is documented as **for testing only** and is
rate-limited to a handful of messages per hour. Password reset — the whole
feature we just built — does not survive a kindergarten's signup day on it.

Sending and receiving are two separate problems.

### 4a. Sending (so Supabase can mail reset links)

- [ ] Sign up at **resend.com** (free: 3,000/month, 100/day — plenty)
- [ ] Add the domain `nahia.net`
- [ ] Resend shows DNS records (a DKIM `TXT`, an SPF `TXT`, sometimes an `MX`
      on a `send.` subdomain). Add them in **Vercel → Settings → Domains → DNS**
      (that is where DNS lives now, after Phase 2)
- [ ] Wait for Resend to show the domain **Verified**
- [ ] Create an API key and keep it somewhere safe

### 4b. Receiving (so `info@nahia.net` is a real address)

Resend only sends. For the landing page's contact address to actually reach you,
pick one:

- **Free forwarding** (recommended to start) — ImprovMX or similar: add their
  `MX` records in Vercel DNS, and `info@nahia.net` forwards into your Gmail. You
  keep using Gmail; the director only ever sees `info@nahia.net`.
- **Zoho Mail free tier** — a real mailbox, free for one domain.
- **Google Workspace** — ~$7/user/month. Only worth it later.

- [ ] `info@nahia.net` receives a test message sent from your phone

---

## Phase 5 — Supabase configuration

### 5a. URLs

Authentication → **URL Configuration**:

- [ ] Site URL: `https://nahia.net`
- [ ] Redirect URLs (add all three):
      - `https://nahia.net/auth/callback`
      - `https://www.nahia.net/auth/callback`
      - `http://localhost:3000/auth/callback`

Password reset fails silently without these. It is the most common way this
flow breaks.

### 5b. SMTP

Authentication → Emails → **SMTP Settings**:

- [ ] Host `smtp.resend.com`, port `465`, username `resend`,
      password = your Resend API key
- [ ] Sender email: `info@nahia.net`
- [ ] Sender name: `Нахиа`

### 5c. Mongolian templates

- [ ] Paste all three from [email-templates.md](email-templates.md)
      (Supabase's defaults are in English — unusable for our parents)

### 5d. Confirmation

- [ ] Switch **Confirm email** ON

> Turning this on stops the `npm run test:*` scripts working, because `signUp`
> no longer returns a session. Run tests before you flip it, or flip it off and
> back for a test run.

---

## Phase 6 — Swap the personal address out of the app

Two one-line changes, once `info@nahia.net` actually receives mail:

- [ ] `src/locales/mn.ts` → `landing.contactEmail`
- [ ] `src/lib/push.ts` → the VAPID `mailto:` (not user-visible)
- [ ] Redeploy

Leave them until the mailbox works — a director emailing an address that
bounces is worse than a gmail.

---

## Phase 7 — Verify end to end on a real Android phone

Push subscriptions and installed PWAs belong to an **origin**. Everything
registered on `tsetserleg.vercel.app` is dead on `nahia.net`.

- [ ] Delete the old home-screen install on every demo phone
- [ ] Open `https://nahia.net`, install to home screen, allow notifications
- [ ] Register a throwaway parent → the Mongolian confirmation mail arrives →
      the link signs you in
- [ ] Forgot password → the Mongolian reset mail arrives → new password works
- [ ] Teacher logs an activity → the parent phone buzzes within seconds
- [ ] Parent files a Чөлөө → it shows on the teacher's room screen and
      pre-marks the child on the Ирц screen
- [ ] `/admin/reports` prints cleanly and the CSV opens in Excel with correct
      Cyrillic

Do this the day *before* the visit, not the morning of.

---

## What this actually costs

| Service | Pilot | Once you charge money |
| --- | --- | --- |
| nahia.net | paid | ~¥1,500/year renewal |
| Vercel | Hobby, free | **Hobby is non-commercial — a paying SaaS needs Pro, $20/mo** |
| Supabase | Free (500MB DB, 1GB storage) | Pro $25/mo when photos outgrow 1GB |
| Resend | Free | Free at this scale |
| Email forwarding | Free | Free |

Two honest limits to plan for, not to fix today:

- **Vercel Hobby forbids commercial use.** Free trial pilot is defensible;
  the month you invoice ₮200,000, move to Pro.
- **Supabase storage is 1GB.** Compressed photos plus thumbnails run roughly
  100–400 KB a post, so a busy kindergarten fills it in well under a year.
  Watch it in the dashboard; the photo-cleanup job in the deferred list is the
  answer when it matters.

At ₮200,000/month from one kindergarten, ~$45/month of infrastructure still
leaves a healthy margin — and it is the same $45 whether you have one
kindergarten or ten.

---

## Order of operations, condensed

```
Phase 0  deploy Wave 4                       (today, 10 min)
Phase 1  click onamae's verification email    (today, 2 min)
Phase 2  nameservers → Vercel                 (today — propagation takes hours)
Phase 3  add the domain in Vercel             (today, then wait)
Phase 4  Resend + forwarding                  (while DNS propagates)
Phase 5  Supabase URLs, SMTP, templates, ON   (after the domain is live)
Phase 6  swap the contact address             (after the mailbox works)
Phase 7  full test on a real phone            (day before the visit)
```
