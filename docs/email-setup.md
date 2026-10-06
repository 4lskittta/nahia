# Email setup, step by step

This is the long version of Phases 4 and 5 in [launch-checklist.md](launch-checklist.md).
Follow it top to bottom. Nothing here is hard, but there are a lot of small
fields, and one of them (SPF) breaks things silently if you get it wrong.

## Why two services and not one

There are two completely different kinds of mail here, and mixing them is how
small projects get their mail marked as spam.

| | Machine mail | Human mail |
| --- | --- | --- |
| Example | "Нууц үг сэргээх" sent by Supabase | A director writing to ask about pricing |
| Volume | 90 parents signing up in one evening | A few a week |
| Sent by | **Resend** | **Zoho**, from `info@nahia.net` |
| If it goes wrong | Nobody can reset a password | You miss a sale |

They get separate senders so a bounce storm from signups can never damage the
reputation of the address directors write to.

**Before starting:** have the onamae DNS screen open in another tab —
ネームサーバー/DNS → **ドメインDNS設定** → `nahia.net` → 次へ進む. Every record
below is added there, the same way you added the A and CNAME records.

### How to read onamae's record form

Whatever a service tells you to add, it maps onto onamae's columns like this:

| Service says | onamae ホスト名 | Note |
| --- | --- | --- |
| Name/Host `@` or "root" or blank | **leave empty** | means `nahia.net` itself |
| Name `resend._domainkey` | `resend._domainkey` | type only the prefix — onamae adds `.nahia.net` |
| Name `send.nahia.net` | `send` | drop the `.nahia.net` part |

- **TTL** `3600` every time.
- **VALUE** — never type a trailing dot; onamae adds it and shows a red error.
- **優先 (priority)** — only `MX` records use this. Lower number = tried first.
- **追加 stages the row. Nothing saves until 確認画面へ進む → 設定する.**

---

## Part 1 — Resend (so Supabase can send password resets)

1. Go to **resend.com** and sign up (free; 3,000 emails/month, 100/day).
2. Left menu → **Domains** → **Add Domain** → type `nahia.net` → create.
3. Resend now shows a table of DNS records. Since Resend moved off Amazon SES
   in August 2026 this is **two `CNAME`s pointing at `forge.rmta.net`** plus a
   DKIM `TXT`, rather than the SPF/MX pair older guides describe.

   > **`rsend` is not a typo.** Resend really does name one host `rsend`, not
   > `resend` — verified: `rsend-apne1.forge.rmta.net` exists,
   > `resend-apne1.forge.rmta.net` does not. Copy their values literally, even
   > where they look misspelled.
4. Add each one in the onamae panel using the mapping table above. Copy the
   values with Resend's copy button; DKIM values are very long and a single
   missing character fails verification.
5. Back in Resend, click **Verify**. It can take a few minutes. Green ticks
   across the table means done.
6. Left menu → **API Keys** → **Create API Key**. Name it `supabase`, permission
   "Sending access".
7. **Copy the key now and paste it somewhere safe.** Resend shows it exactly
   once. It starts with `re_`.

Resend says verification can take up to 4 hours; "pending" on its own means
nothing is wrong. Check whether the records are actually published before
touching anything:

```bash
for q in "rsend.nahia.net&type=CNAME" "send.nahia.net&type=CNAME" \
         "resend._domainkey.nahia.net&type=TXT"; do
  curl -s "https://dns.google/resolve?name=$q" | python3 -m json.tool | head -20
done
```

`"Status": 0` with an answer means the record is live and the delay is Resend's
side. If verification still fails hours later, compare the value you entered
with theirs character by character — a trailing space from pasting is the usual
cause.

> **Never paste an API key into a chat, an issue, or a commit.** If one has been
> exposed, delete it in Resend and create a replacement — it takes seconds, and
> a leaked sending key means someone else can send mail as your domain.

---

### ⚠️ If Resend gave you an MX record on the root

Resend's **inbound** (receiving) feature adds an `MX` on the bare domain, like
`inbound-smtp.ap-northeast-1.amazonaws.com`. That record decides where *all*
mail to `@nahia.net` is delivered.

It is harmless while nothing else handles your mail, but it **collides with the
mailbox in Part 2** — Zoho's `MX` records go on the same bare domain, and mail
cannot sensibly be delivered to two different providers.

- [ ] When you set up the mailbox, **delete Resend's root `MX`** and put the
      mailbox provider's `MX` records there instead
- [ ] Unless you are actually using Resend to *receive* mail programmatically
      (we are not), you can delete it now

> **Turning the feature off in Resend does not remove the record.** DNS records
> live at onamae and only you can delete them: ドメインDNS設定 → the 登録済 list
> → tick 削除 on the `MX` row → 確認画面へ進む → 設定する. Allow up to the
> record's TTL (3600s = 1 hour) for it to disappear publicly. Verify with:
> `curl -s "https://dns.google/resolve?name=nahia.net&type=MX"`

---

## Part 2 — Zoho Mail (so `info@nahia.net` is a real mailbox)

1. Go to **zoho.com/mail** → pricing → choose **Mail Lite** (~$1/user/month,
   billed annually). Pick 1 user. Pick the data centre nearest you.
2. During signup choose **"Sign up with a domain I already own"** and enter
   `nahia.net`.
3. Zoho asks you to prove you own the domain — it gives a `TXT` (sometimes a
   `CNAME`). Add it in the onamae panel, then click **Verify** in Zoho.
4. Zoho then shows **MX records** — usually three, like `mx.zoho.com`,
   `mx2.zoho.com`, `mx3.zoho.com`, with priorities `10`, `20`, `50`.
   Add each as an `MX` record in onamae: ホスト名 **empty**, TYPE `MX`,
   VALUE the server name, **優先** the priority number.
5. Zoho will also give you a DKIM `TXT` record. Add that too.
6. In Zoho's admin, create the user **`info@nahia.net`**.
7. Install the **Zoho Mail** app on your phone and sign in, OR set Zoho to
   forward a copy to your Gmail so there is only one inbox to watch.
8. Send a test message from your phone to `info@nahia.net` and confirm it
   arrives. Then reply to it and confirm the reply arrives looking right.

---

## Part 3 — The SPF record (read this one carefully)

**A domain may have exactly one SPF record.** If two services each give you one
and you add both as separate `TXT` records on the empty hostname, mail providers
see a conflict and start sending your mail to spam — with no error anywhere.

Resend's current CNAME-based setup may not ask for a root SPF at all (ours did
not — `nahia.net` has no `TXT` record). If that stays true, the root SPF only
needs the mailbox provider's include and there is nothing to merge. Check before
assuming either way.

So: add **one** `TXT` record on the empty hostname that contains **both**
includes. It looks like this:

```
v=spf1 include:_spf.resend.com include:zoho.com ~all
```

- One `v=spf1` at the start, one `~all` at the end, every `include:` in between.
- Use the exact `include:` values **your** Resend and Zoho screens show — they
  differ by region and change over time.
- If Resend put its SPF on a `send` subdomain instead of the root, there is no
  conflict: add Resend's as given, and the root SPF only needs Zoho's include.

After saving, check it:

```bash
curl -s "https://dns.google/resolve?name=nahia.net&type=TXT" | python3 -m json.tool
```

You should see exactly one string starting `v=spf1`.

---

## Part 4 — Supabase

Dashboard → your project → **Authentication**.

### 4a. URL Configuration

| Field | Value |
| --- | --- |
| Site URL | `https://nahia.net` |
| Redirect URLs | `https://nahia.net/auth/callback` |
| | `https://www.nahia.net/auth/callback` |
| | `http://localhost:3000/auth/callback` |

Add all three redirect URLs (there is an "Add URL" button). **Without these,
password reset fails silently** — the mail arrives, the link opens, and the user
lands back at login with no explanation.

Site URL must be the apex `https://nahia.net`, because that is our canonical
domain — `www` redirects to it.

### 4b. SMTP

Authentication → **Emails** → **SMTP Settings** → enable custom SMTP.

| Field | Value |
| --- | --- |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` (literally the word) |
| Password | your Resend API key, the `re_...` one |
| Sender email | `info@nahia.net` |
| Sender name | `Нахиа` |

The default Supabase sender is rate-limited to a handful per hour and is for
testing only — this step is what makes password reset survive a real signup day.

### 4c. Mongolian templates

Authentication → Emails → **Templates**. Paste the subject and HTML for each of
the three from [email-templates.md](email-templates.md). Supabase's defaults are
in English.

Leave `{{ .ConfirmationURL }}` exactly as it is — that is the link.

### 4d. Turn on email confirmation

Authentication → Providers → Email → **Confirm email** → ON.

> **Do this last.** With it on, `signUp` no longer returns a session, so every
> `npm run test:*` script stops working. Run `npm run test:absence` and anything
> else you want to check *before* flipping it.

---

## Part 5 — Prove it works

On a real Android phone, on mobile data (not your home wifi):

- [ ] Open `https://nahia.net`, register a throwaway parent account
- [ ] The confirmation mail arrives **in Mongolian**, from `Нахиа`
- [ ] Clicking the link signs you in
- [ ] Log out → "Нууц үгээ мартсан уу?" → the reset mail arrives in Mongolian
- [ ] The link opens `/reset` and a new password works
- [ ] Neither mail landed in spam
- [ ] Send a message to `info@nahia.net` and reply from it

When all of those pass, tell me and I will swap the two `4lskitta@gmail.com`
strings in the app for `info@nahia.net` and redeploy.
