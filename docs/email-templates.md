# Supabase auth emails (Mongolian)

Supabase ships these templates in English. Every one of them is read by a
Mongolian parent or teacher, so they belong in Mongolian like every other
user-facing string.

**Where:** Supabase Dashboard → Authentication → Emails → Templates.
Paste the subject into "Subject heading" and the HTML into the body.

**Do not change `{{ .ConfirmationURL }}`** — Supabase replaces it with the
one-time link that lands on `/auth/callback`, which exchanges the code for a
session. It is the only moving part.

**Before these work reliably:** attach your own SMTP (Authentication → Emails →
SMTP Settings). The built-in sender is rate-limited to a few messages per hour
and is documented as being for testing only — it will not survive a real
kindergarten's signup day.

---

## 1. Reset password (Нууц үг сэргээх)

**Subject:** `Нахиа — нууц үг сэргээх`

```html
<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1c1917">
  <div style="font-size:32px;text-align:center">🌱</div>
  <h1 style="font-size:20px;text-align:center;margin:8px 0 24px">Нахиа</h1>

  <p style="font-size:16px;line-height:1.6">Сайн байна уу,</p>
  <p style="font-size:16px;line-height:1.6">
    Та Нахиа аппын нууц үгээ сэргээх хүсэлт илгээлээ.
    Доорх товч дээр дарж шинэ нууц үгээ оруулна уу.
  </p>

  <p style="text-align:center;margin:28px 0">
    <a href="{{ .ConfirmationURL }}"
       style="display:inline-block;background:#f97316;color:#fff;font-size:16px;font-weight:600;text-decoration:none;padding:14px 28px;border-radius:12px">
      Нууц үг сэргээх
    </a>
  </p>

  <p style="font-size:14px;line-height:1.6;color:#57534e">
    Энэ холбоос 1 цагийн дараа хүчингүй болно.
    Хэрэв та ийм хүсэлт илгээгээгүй бол энэ захидлыг үл тоомсорлоорой —
    таны нууц үг хэвээр хадгалагдана.
  </p>

  <hr style="border:none;border-top:1px solid #e7e5e4;margin:24px 0">
  <p style="font-size:12px;color:#a8a29e;text-align:center">
    Нахиа — Монголын цэцэрлэгүүдэд зориулав
  </p>
</div>
```

---

## 2. Confirm signup (И-мэйл баталгаажуулах)

**Subject:** `Нахиа — и-мэйлээ баталгаажуулна уу`

```html
<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1c1917">
  <div style="font-size:32px;text-align:center">🌱</div>
  <h1 style="font-size:20px;text-align:center;margin:8px 0 24px">Нахиа</h1>

  <p style="font-size:16px;line-height:1.6">Сайн байна уу,</p>
  <p style="font-size:16px;line-height:1.6">
    Нахиа аппд бүртгүүлсэнд баярлалаа.
    Доорх товч дээр дарж и-мэйлээ баталгаажуулна уу.
  </p>

  <p style="text-align:center;margin:28px 0">
    <a href="{{ .ConfirmationURL }}"
       style="display:inline-block;background:#f97316;color:#fff;font-size:16px;font-weight:600;text-decoration:none;padding:14px 28px;border-radius:12px">
      Баталгаажуулах
    </a>
  </p>

  <p style="font-size:14px;line-height:1.6;color:#57534e">
    Баталгаажуулсны дараа хүүхдийнхээ кодыг оруулж, бүлэгтээ нэгдэнэ.
    Хэрэв та бүртгүүлээгүй бол энэ захидлыг үл тоомсорлоорой.
  </p>

  <hr style="border:none;border-top:1px solid #e7e5e4;margin:24px 0">
  <p style="font-size:12px;color:#a8a29e;text-align:center">
    Нахиа — Монголын цэцэрлэгүүдэд зориулав
  </p>
</div>
```

---

## 3. Change email address (И-мэйл солих)

Rarely used, but it exists and would otherwise arrive in English.

**Subject:** `Нахиа — и-мэйл хаяг солих`

Same HTML as #2, with this paragraph in place of the second one:

```html
  <p style="font-size:16px;line-height:1.6">
    Та Нахиа аппын и-мэйл хаягаа солих хүсэлт илгээлээ.
    Доорх товч дээр дарж баталгаажуулна уу.
  </p>
```

---

## Checklist when the domain is live

- [ ] SMTP configured with a sender at `nahia.net` (e.g. `info@nahia.net`)
- [ ] Sender name set to `Нахиа`
- [ ] All three templates pasted in Mongolian
- [ ] Site URL = `https://nahia.net`
- [ ] Redirect URLs include `https://nahia.net/auth/callback`,
      `https://www.nahia.net/auth/callback`, `http://localhost:3000/auth/callback`
- [ ] "Confirm email" switched ON in production
- [ ] Send yourself a real password reset on a phone, end to end
