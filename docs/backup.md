# Backup and restore

Supabase's free tier has **no point-in-time recovery**. Once a real kindergarten
keeps a year of attendance, photographs and messages in this project, losing it
is not an inconvenience — it is the end of the business and a betrayal of the
school's trust. Treat this page as the most important operational document here.

**An untested backup is not a backup.** Step 3 is the one people skip.

---

## 1. Take a backup

```bash
npm run backup                 # all tables + a storage inventory
node --env-file=.env.local scripts/backup.mjs --photos   # also downloads images
```

Output lands in `backups/<timestamp>/` — one JSON file per table, one inventory
per storage bucket, and `_manifest.json` with the row counts.

`backups/` is git-ignored on purpose: it contains children's names and
photographs. **Keep copies somewhere private and encrypted**, not in a shared
Drive folder and not on the laptop you carry to kindergartens.

Run it **weekly**, and always **before running a migration**.

## 2. What is and is not covered

| Covered | Not covered |
| --- | --- |
| Every application table | Auth users (`auth.users` — passwords, identities) |
| Storage file inventory | RLS policies, functions, triggers (they live in `supabase/migrations/`) |
| Image files, with `--photos` | Realtime config, project settings |

Two consequences worth understanding:

- **Schema is recovered from the migrations**, which are in git. That is why
  `supabase/migrations/` is part of the backup story and must never be edited
  retroactively — re-running `0001` … `0016` in order rebuilds the structure.
- **Auth users are not in this export.** If the project itself is lost, people
  re-register and redeem their invite codes again. Rebuilding a kindergarten
  from a backup is therefore: run the migrations, restore the rows, re-issue
  codes. Painful but survivable. Losing the rows is not.

## 3. Test the restore — actually do this

Once, before the first paying customer, and after any change to this script:

1. Create a second, empty Supabase project (the free tier allows this)
2. Run every migration in `supabase/migrations/` in order
3. Load the JSON files in the order they are listed in `TABLES` in
   `scripts/backup.mjs` — that order is deliberate, so foreign keys resolve
   (kindergartens → profiles → classes → children → everything else)
4. Point a local `.env.local` at the restored project and open the app
5. Confirm: a class lists its children, a child's attendance history is intact,
   and a photo opens

If step 5 passes, you have a backup. If you have never done step 5, you do not.

## 4. When to upgrade

Supabase Pro adds daily backups, and point-in-time recovery is available on top.
Once a kindergarten is paying you, that cost is trivially justified — this
script is the stopgap until then, not the destination.
