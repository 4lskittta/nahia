@AGENTS.md

# Tsetserleg — Kindergarten management SaaS

A private, structured replacement for the Facebook/Messenger groups Mongolian
kindergartens use today. Multi-tenant SaaS; the buyer is the kindergarten director.

## Users (three roles per kindergarten)
- **admin** (Захирал) — manages classes, teachers, children, enrollments; posts announcements.
- **teacher** (Багш) — daily digests, attendance, incident pings. NOT tech-savvy.
- **parent** (Эцэг эх) — sees only their own child's data. On cheap Android phones, slow internet.

## Golden rules
1. **Mongolian-first.** Every user-facing string is Mongolian (Cyrillic) and lives in
   `src/locales/mn.ts`. NEVER hardcode UI text in a component. Code/comments/DB
   identifiers are English.
2. **Mobile-first, always.** Design for a cheap Android phone on slow internet:
   small bundles, big tap targets, loading states, compressed images.
3. **Multi-tenant from day one.** Every table has `kindergarten_id`. Data is scoped
   to one kindergarten.
4. **RLS on every table.** Security lives in the database, not the UI. A parent must
   never read another class's data even via a crafted API call. Write and explain an
   RLS policy alongside every table.
5. **Keep logic in Supabase** (RLS, RPC) and API routes, not buried in web components —
   a React Native app must be able to reuse it later.

## Language conventions
- Default locale: `mn`. English may be added later via `src/locales/en.ts`.
- Timezone: **Asia/Ulaanbaatar**. Currency: ₮ (MNT).
- Glossary (use consistently): Цэцэрлэг=kindergarten, Бүлэг/Анги=class, Багш=teacher,
  Эцэг эх=parent, Хүүхэд=child, Ирц=attendance, Ирсэн=present, Ирээгүй/Тасалсан=absent,
  Өдрийн тойм=daily digest, Зарлал=announcement, Зурвас=message, Илгээх=send,
  Хадгалах=save, Зураг=photo, Тохиргоо=settings.

## Tech stack
- Next.js 16 (App Router, TypeScript, `src/`) — NOTE: Next 16 has breaking changes vs
  older versions; consult `node_modules/next/dist/docs/` before using unfamiliar APIs.
- Supabase: Postgres + Auth + Storage + RLS. Hosted project (see `.env.local.example`).
- Tailwind CSS v4 (mobile-first).
- `browser-image-compression` — compress photos client-side BEFORE upload. Photos must
  never upload at full size.
- Deploy target: Vercel. Keep infra on free tiers at pilot scale.

## Project structure
```
src/
  app/                 App Router routes (role dashboards added per phase)
  components/ui/        shared mobile-first primitives (Button, ...)
  lib/
    supabase/           client.ts (browser), server.ts (server components/actions)
    i18n/               getDictionary(), Locale/Dictionary types
  locales/mn.ts         ALL Mongolian UI strings (single source of truth)
  types/database.ts     generated Supabase types (regenerate after schema changes)
supabase/
  migrations/           SQL migrations: schema + RLS, one step at a time
docs/decisions.md       running log of decisions
```

## How strings work
```ts
import { getDictionary } from "@/lib/i18n";
const t = getDictionary();      // returns the mn dictionary, fully typed
// t.attendance.present -> "Ирсэн"
```

## Supabase clients
- Client Components: `import { createClient } from "@/lib/supabase/client"`.
- Server Components / Route Handlers / Server Actions:
  `import { createClient } from "@/lib/supabase/server"` (async).
- Both use the anon key → RLS applies. The service-role key bypasses RLS: server-only,
  never in a Client Component.

## Build phases (one at a time; user tests each before continuing)
- **0** Setup ✅  · **1** Auth/roles/tenant · **2** Attendance · **3** Daily digest ·
  **4** Incident pings · **5** Messaging · **6** Announcements + PWA polish.
- LATER (don't build, don't block): monthly PDF summaries, teacher activity scores,
  QPay tips, push notifications, React Native app, photo cleanup job, billing/payments.

## Working agreement
- Before each phase: brief plan + schema/RLS → user approves → then build.
- Ask before major decisions. Explain key decisions in 2–3 sentences (user is learning).
- Log decisions in `docs/decisions.md`.
