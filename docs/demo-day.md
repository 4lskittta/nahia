# Demo day — the kindergarten visit

The product is finished enough. This is about the forty minutes in the
director's office.

---

## The evening before

- [ ] `node --env-file=.env.local scripts/setup-demo.mjs` against production,
      then **write the three logins on paper**. Never type credentials from
      memory in front of a customer.
- [ ] Three devices signed in and left open: **director**, **teacher**,
      **parent**. The parent one should be a phone.
- [ ] Install the PWA on the parent phone **from `https://nahia.net`** and allow
      notifications. An install from the old `.vercel.app` address will not
      receive push — subscriptions belong to an origin.
- [ ] Mint one **director code** at `/platform` and write it on a slip of paper.
- [ ] Print the leaflet.
- [ ] Charge everything. Bring your own hotspot.
- [ ] Record a 60-second screen capture of the teacher→parent push, as backup.

## The ten minutes that matter

Do not open with features. Open with their problem.

**1. Ask first (2 min).**
> "Танай цэцэрлэг эцэг эхтэйгээ яаж харилцдаг вэ?"
> "Facebook группт хэдэн эцэг эх байдаг вэ? Хэд нь идэвхтэй вэ?"

Let her describe the mess. Everything after this is an answer to something she
said herself.

**2. The teacher's morning (2 min).** On the teacher phone: open the room, tap
three children absent, save. Under a minute.
> "Багш өглөө нэг минут зарцуулна. Өөр юу ч бичих шаардлагагүй."

**3. The moment (1 min).** This is the demo. Teacher posts a photo with a note →
**the parent phone buzzes in front of her.** Say nothing while it happens.

**4. Her own screen (2 min).** The director dashboard: today's attendance per
class, and parent activation. Then `/admin/reports` — last month, printable.
> "Сар бүр энэ тайланг хэвлээд өгнө."

**5. Privacy (2 min).** The question she will ask anyway, answered before she
asks:
> "Эцэг эх зөвхөн өөрийн хүүхдийнхээ мэдээллийг харна. Ангийнх нь ч бусад
> хүүхдийг харахгүй. Зураг хаалттай хадгалагдана. Би ч гэсэн хүүхдийн нэр,
> зураг, зурвасыг харж чадахгүй — зөвхөн нийт тоо харагдана."

Show `/privacy` on the phone. Very few vendors can show that page.

**6. The ask (1 min).** Not "what do you think" — a date.
> "Эхний сар үнэгүй. Маргааш бүлгүүдээ үүсгээд эхлэх үү?"

## What she will ask, and the honest answer

**"Багш нар сурч чадах уу?"** — Show the Ирц flow again. That is the whole
answer. Nothing else needs learning on day one.

**"Эцэг эхчүүд апп татах уу?"** — No app store. A link, add to home screen. The
code goes into the Facebook group they already use, and parents join themselves.

**"Хүүхдийн зураг хаана хадгалагдах вэ?"** — A closed store; only that child's
parents and their teacher can open it, through a link that expires.

**"Үнэ хэд вэ?"** — By size. Say the band that applies to *her* kindergarten,
not all three.

**"Хэрэв болихоор бол?"** — Her data is hers; you export it and she keeps it.
Thirty days' notice either way.

**"Та хэн бэ? Компани мөн үү?"** — Answer plainly. A small Mongolian team that
built this for Mongolian kindergartens beats a vague answer.

## If something breaks

Their wifi will be bad. Use your hotspot from the start rather than discovering
it mid-demo. If the network dies anyway, switch to the screen recording and keep
talking — do not debug in front of her.

If a feature misbehaves, say so plainly and move on. A founder who says "тэр
алдааг энэ долоо хоногт засна" reads as trustworthy. One who pretends does not.

## Afterwards, the same day

- [ ] Email her from `info@nahia.net` with the leaflet attached and the agreed
      next step in the first sentence.
- [ ] Write down every question she asked that you could not answer well.
- [ ] If she said yes: issue the director code, and be physically present when
      she creates the first class.

That last one matters more than anything in this file. The pilot succeeds or
fails on **parent activation** — watch that number on her dashboard in week one,
and chase the classes that lag.
