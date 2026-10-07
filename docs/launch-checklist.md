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
the Vercel CLI, and `vercel login` is an interactive browser flow — it has to be
run by hand once, after which the session persists on disk.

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

**Decision: keep DNS at onamae.** An earlier draft of this runbook said to hand
the nameservers to Vercel; that was wrong for this domain and cost a day.

Vercel only *hosts* a DNS zone for domains registered through Vercel. This one
is registered at onamae (`Registrar: Third Party`), so pointing the nameservers
at `ns1/ns2.vercel-dns.com` delegates the domain to a server that has no records
for it — every lookup returns SERVFAIL, including the nameserver lookup itself.
`npx vercel domains inspect nahia.net` shows this as ✘ against both nameservers
with an empty "Intended Nameservers".

**If that state is ever reached again:** onamae → ネームサーバー/DNS →
**ネームサーバー設定** → select the domain → **お名前.comのネームサーバーを使う**
(the `01.dnsv.jp`–`05.dnsv.jp` set). The records in ドメインDNS設定 are untouched
and resume working once the delegation returns.

A nameserver change happens at the `.net` registry and takes hours — up to 24 —
unlike a record edit, which is minutes. It is the slowest step here, so get it
right once. One rule either way: **all DNS records live in one place**, and that
place is onamae.

### The records (copy the values from YOUR Vercel dashboard)

| Type | Name (ホスト名) | Value |
| --- | --- | --- |
| `A` | *(empty = the apex)* | `216.198.79.1` |
| `CNAME` | `www` | `2e7f43c86512fc3f.vercel-dns-017.com` |

The CNAME value is unique to this project — never copy one from a blog post.
Vercel's own panel notes it is expanding its IP range and that the old
`76.76.21.21` is legacy, which is exactly why these get copied fresh each time.

### Adding them at onamae

1. [ ] お名前.com Navi → **ネームサーバー/DNS**. Three options appear:

       | Menu item | What it does |
       | --- | --- |
       | ネームサーバー設定 | Changes *which* nameservers run your DNS — not this |
       | **ドメインDNS設定** | **Edits the records themselves — this one** |
       | サーバーDNS設定 | For onamae's own rental hosting, which we do not have |
2. [ ] Select `nahia.net` → **次へ進む**
3. [ ] **DNSレコード設定を利用する** → **設定する**
4. [ ] Add the `A` record: ホスト名 **empty**, TYPE `A`, VALUE `216.198.79.1`,
       TTL 3600 → **追加**
5. [ ] Add the `CNAME`: ホスト名 `www`, TYPE `CNAME`, VALUE the
       `...vercel-dns-017.com` value, TTL 3600 → **追加**
6. [ ] **確認画面へ進む** → **設定する**

An empty ホスト名 is how onamae writes "the domain itself" — it is the same
thing Vercel displays as `@`.

Two things this screen will reject without explaining well:

- **No trailing dot in VALUE.** onamae appends it itself and shows a red banner
  (末尾の「.」ドットは…入力しないでください) if you type one. A space copied
  along with the value trips the same check. When in doubt, clear the field and
  type the value by hand.
- **追加 only stages a row.** Nothing is saved until 確認画面へ進む → 設定する
  at the bottom of the page.

Watch for a pre-existing `A` record on the apex (onamae's parking page) or an
active **URL転送設定** — either will fight the new record. Remove them.

This same screen is where the ImprovMX `MX` records and the Resend `TXT`
records go in Phase 4. One domain, one DNS panel, everything in it.

Propagation is usually minutes here, since the nameservers are not changing.

- [ ] Confirm the nameservers really are onamae's, not Vercel's:
      `npx vercel domains inspect nahia.net`, or check the public record at
      `https://rdap.verisign.com/net/v1/domain/nahia.net`
- [ ] Back in Vercel, press **Refresh** on both domains until
      *Invalid Configuration* becomes valid. SSL is then issued automatically.

### Which name is the real one: `nahia.net` or `www.nahia.net`?

As added, Vercel made `www.nahia.net` the production domain and set `nahia.net`
to 308-redirect to it. **Flip that** — `nahia.net` is what goes on a leaflet and
what a director types:

- [ ] Vercel → Domains → `nahia.net` → **Connect to an environment** →
      Production
- [ ] `www.nahia.net` → **Redirect to Another Domain** → `nahia.net`
- [ ] Whichever you choose, Supabase's **Site URL** in Phase 5 must be that same
      one, or the auth links will bounce between hosts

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

### About `tsetserleg.vercel.app`

It *can* be removed — there is a **Remove** button on it in the Domains list.
Don't. It is the address that works while DNS is still propagating, and it costs
nothing to keep as a fallback.

**Leave it connected to Production.** Several domains can serve the Production
environment at once; they are not in competition. Do not switch it to "Redirect
to Another Domain" either — that would throw away the working fallback. The only
thing to change is which domain is *primary*, once `nahia.net` validates, so
that is the name Vercel reports and the one everything else points at.

- [ ] Optional: rename the Vercel project `tsetserleg` → `nahia`, so the
      automatic address becomes `nahia.vercel.app` and no director ever glimpses
      the old brand. Run `npx vercel link` afterwards if the CLI complains.

---

## Phase 3.5 — Get the code off this one disk

Right now the only copy of this project is one folder on one WSL disk: 15
migrations, the whole app, the decision log. A remote is a backup first and a
deploy pipeline second.

- [ ] `sudo apt install gh && gh auth login` (interactive, browser)
- [ ] Vercel needs the **GitHub App installed**, not merely authorized. If
      Vercel appears only under GitHub → Settings → Applications →
      *Authorized GitHub Apps*, that is the OAuth login and is not enough.
      Install it from the Vercel project: Settings → Git → Connect Git
      Repository, which runs the install flow and grants access to the repo.
- [ ] Create the repo and push — **private**, because `.env.local` patterns and
      the pitch material live here
- [ ] Connect the repo in Vercel → auto-deploy on push, no more CLI

Never paste a token or password into a chat message; authenticate the tool on
the machine instead and let it hold the secret.

---

## ✅ Phases 0–3 complete (6 October 2026)

`https://nahia.net` is live and serving the app, verified end to end:

| Check | Value |
| --- | --- |
| `nahia.net` A | `216.198.79.1` |
| `www.nahia.net` CNAME | `2e7f43c86512fc3f.vercel-dns-017.com` |
| Canonical | `nahia.net`; `www` returns `308 → https://nahia.net/` |
| SSL | Let's Encrypt, `CN=nahia.net`, expires 4 Jan 2027 (auto-renews) |
| Routes | `/`, `/login`, `/reset`, `/onboarding`, manifest all `200` |

Nameservers ended at onamae's `01–04.dnsv.jp` with the A and CNAME records in
ドメインDNS設定. Wave 4 is deployed to production.

**Useful one-liner when DNS looks wrong** — it distinguishes the two failures
that look identical in a dashboard:

```bash
curl -s "https://dns.google/resolve?name=nahia.net&type=A" | python3 -m json.tool
```

`Status: 0` = answered. `Status: 3` (NXDOMAIN) = the zone exists but the record
does not. `Status: 2` (SERVFAIL) = **no nameserver is answering for the zone at
all** — a delegation problem, not a record problem. The registry view is at
`https://rdap.verisign.com/net/v1/domain/nahia.net`.

---

## ✅ Phase 3.5 complete (7 October 2026)

- Private repo: **https://github.com/4lskittta/nahia**
- Connected to the Vercel project, so **pushing to `main` now deploys**. The
  CLI is no longer needed for routine releases.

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

A domain does not come with a mailbox, and Resend only *sends*. Checked in
October 2026: **Zoho's free plan still exists but is not worth chasing** — it is
restricted to 5 users / 1 domain / 5GB, has **no IMAP or POP** (so it cannot be
pulled into Gmail; it becomes a second inbox), and is limited to certain regions
and data centres, which is why it may not even be offered here.

**If a small spend is acceptable, buy the mailbox — it is the simpler life.**
Checked October 2026:

| Option | Cost | Why |
| --- | --- | --- |
| **Zoho Mail Lite** | **~$1/user/month** (annual) | A real mailbox with IMAP/POP — the exact thing missing from their free tier. ~$12/year. **Recommended.** |
| Google Workspace Business Starter | ~$7/user/month | The Gmail you already know, 30GB, Drive. Seven times the price for familiarity. |
| Free route (below) | $0 | Works, but is two services plus a Gmail send-as to configure. |

At ₮200,000/month from a single kindergarten, $12 a *year* for the address a
director replies to is not a decision worth agonising over. Pay the $1 and skip
the rest of this section — then just add Zoho's `MX` and `TXT` records in the
onamae panel and create `info@nahia.net`.

> **Keep Resend anyway for Supabase.** Even with a paid mailbox, auth email
> (password resets, confirmations) should go out through Resend, not through
> your mailbox provider: mailbox SMTP has daily caps meant for human mail, and
> a bounce storm from signup emails should never damage the reputation of the
> address directors write to. Machine mail and human mail, separate senders.
> That means the SPF rule below still applies.

---

**The free combination — and it reuses Resend, which Phase 4a needs anyway:**

| Direction | Service | Cost |
| --- | --- | --- |
| Receiving | ImprovMX forwarding → your Gmail | free |
| Sending | Resend SMTP via Gmail's "Send mail as" | free |

The result: `info@nahia.net` arrives in the Gmail you already read, and replies
go out *from* `info@nahia.net`. One inbox, both directions look professional,
no nameserver change, nothing new to check.

#### Receiving

- [ ] improvmx.com → add `nahia.net` → forward `info@` to your Gmail
      (free tier: 1 domain, 25 aliases, 500 forwards/day — far beyond our needs)
- [ ] Add ImprovMX's `MX` records in the **onamae DNS panel**, same place as
      the Vercel records from Phase 2
- [ ] Send a test from your phone to `info@nahia.net` and watch it land

#### Sending (reply as info@nahia.net from inside Gmail)

- [ ] Gmail → Settings → Accounts and Import → **Send mail as** → Add another
      email address → `info@nahia.net`, name `Нахиа`
- [ ] When it asks for an SMTP server, give it the **Resend** credentials from
      Phase 4a: `smtp.resend.com`, port `465`, username `resend`,
      password = your Resend API key
- [ ] Confirm the verification mail (it arrives via ImprovMX)
- [ ] Send yourself a test *from* `info@nahia.net` and check it does not land
      in spam

> **The SPF trap.** A domain may have only **one** SPF `TXT` record. ImprovMX
> and Resend each hand you one — adding both silently breaks your email
> deliverability. Merge them into a single record instead, e.g.
> `v=spf1 include:spf.improvmx.com include:_spf.resend.com ~all` (or
> `include:zoho.com` in place of improvmx if you took the paid route), using the
> exact `include:` values each service shows you. Where Resend asks for records
> on a `send.` subdomain, there is no conflict and you can add them as given.

- [ ] One SPF record only, with both includes merged
- [ ] `info@nahia.net` both receives *and* replies correctly

Upgrade path if forwarding ever stops being enough: the paid table at the top
of this section.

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
Phase 2  two DNS records at onamae            (today — minutes, not days)
Phase 3  add the domain in Vercel             (today, then wait)
Phase 3.5 git remote, so one disk is not the only copy
Phase 4  Resend + forwarding                  (while DNS propagates)
Phase 5  Supabase URLs, SMTP, templates, ON   (after the domain is live)
Phase 6  swap the contact address             (after the mailbox works)
Phase 7  full test on a real phone            (day before the visit)
```
