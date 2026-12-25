# Nahia

A private communication app for Mongolian kindergartens. It puts attendance, daily logs, photos and messages in one place, replacing the Facebook groups most kindergartens use today.

Live at [nahia.net](https://nahia.net). No kindergarten uses it yet. The interface is in Mongolian, so the captions below explain each screen.

| Teacher | Parent |
| --- | --- |
| <img src="docs/screenshots/teacher.webp" width="300" alt="Teacher home screen"> | <img src="docs/screenshots/parent.webp" width="300" alt="Parent home screen"> |
| Tap a child to switch between present and absent. The orange button logs a meal, nap, photo or note for several children at once. | Today's attendance for their own child, a button to report an absence, announcements, and the day's log. |

<img src="docs/screenshots/director.webp" alt="Director dashboard">

The director sees today's attendance by class and which families have not joined yet. Monthly attendance can be printed or exported as CSV.

All names in the screenshots are sample data.

## Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Supabase: PostgreSQL, Auth, Storage, Realtime
- Vercel, running in Singapore next to the database

## Design decisions

**Access control lives in the database.** Every table has PostgreSQL row-level security. Calling the API directly, without the app, still returns nothing about another family's child or another kindergarten. `scripts/test-rls.mjs` checks this by creating real users and trying.

**A backup counts only after a restore.** The first backup exported every table as JSON, but it could not bring logins back. I rebuilt it on PostgreSQL `COPY` and restored it into a separate project, where all 24 tables matched. Details are in [docs/backup.md](docs/backup.md).

**It has to work on a slow phone connection.** Photos are compressed on the device before upload, and signed photo URLs are requested in one batch instead of one call per image.

More decisions, with reasons, are in [docs/decisions.md](docs/decisions.md).

## Run it locally

```bash
npm install
cp .env.local.example .env.local   # add your Supabase project's keys
# run the SQL files in supabase/migrations/ in order
npm run dev
```

The access tests create users in whatever project they point at, so use a test project:

```bash
npm run test:rls
```

## Use of AI

I built this with Claude Code. I decided what to build and who can see what, and I tested how it behaves.
