# Backup and restore

Supabase's free tier has **no point-in-time recovery**. Once a real kindergarten
keeps a year of attendance, photographs and messages in this project, losing it
is not an inconvenience — it is the end of the business and a betrayal of the
school's trust. Treat this page as the most important operational document here.

**An untested backup is not a backup.** Step 3 is the one people skip.

---

## 1. Take a backup

There are two, and they do different jobs. **Run both.**

```bash
npm run backup:sql             # Postgres dump — the one that RESTORES
npm run backup                 # JSON rows + storage inventory — readable, portable
node --env-file=.env.local scripts/backup.mjs --photos   # also downloads images
```

**`backup:sql` is the real backup.** It dumps `public` *and* `auth`, so accounts
and password hashes come back and every login keeps working.

**`backup` (JSON) cannot restore a working system on its own.** It has every
row, but not `auth.users` — and `profiles.id` references those ids, which
Supabase's admin API cannot recreate with a chosen value. So logins are lost and
every table referencing `profiles` fails to load. Keep it for reading data,
inspecting a row, or moving data somewhere that is not Postgres. Do not rely on
it to recover.

`backup:sql` needs `pg_dump` (`sudo apt install postgresql-client`) and
`SUPABASE_DB_URL` in `.env.local`, from Dashboard → Settings → Database →
Connection string (URI).

Output lands in `backups/<timestamp>/` — one JSON file per table, one inventory
per storage bucket, and `_manifest.json` with the row counts.

`backups/` is git-ignored on purpose: it contains children's names and
photographs. **Keep copies somewhere private and encrypted**, not in a shared
Drive folder and not on the laptop you carry to kindergartens.

Run it **weekly**, and always **before running a migration**.

## 2. What is and is not covered

| | `backup:sql` | `backup` (JSON) |
| --- | --- | --- |
| Application tables | ✅ | ✅ |
| **Auth users / logins** | ✅ | ❌ |
| Schema, RLS, functions | from `supabase/migrations/` | from `supabase/migrations/` |
| Storage **files** | ❌ — use `backup --photos` | ✅ with `--photos` |
| Realtime config, project settings | ❌ | ❌ |

Neither dumps storage objects, so `backup --photos` remains part of a complete
backup. A full set is: `backup:sql` + `backup --photos` + the git repo.

Two consequences worth understanding:

- **Schema is recovered from the migrations**, which are in git. That is why
  `supabase/migrations/` is part of the backup story and must never be edited
  retroactively — re-running `0001` … `0016` in order rebuilds the structure.
- **The JSON export has no auth users.** That was the gap `backup:sql` closes.
  If you only ever have JSON, recovery means every parent and teacher
  re-registering and redeeming a fresh code — plausible for one pilot class,
  not for a school mid-year.

## 3. Test the restore — actually do this

Once, before the first paying customer, and after any change to this script:

1. Create a second, empty Supabase project (the free tier allows this)
2. Run every migration in `supabase/migrations/` in order, `0001` … `0016`
3. Load the dump:

   ```bash
   psql "<the new project's connection string>" -f backups/sql-<stamp>/data.sql
   ```

   It is `--inserts --on-conflict-do-nothing`, so rows the migrations already
   seeded (the incident templates) are skipped rather than colliding.
4. Point a local `.env.local` at the restored project and open the app
5. Confirm: **you can log in as a real account**, a class lists its children, a
   child's attendance history is intact, and a photo opens

Step 5's first clause is the whole point. A restore that loads rows but leaves
nobody able to sign in has not recovered anything.

If step 5 passes, you have a backup. If you have never done step 5, you do not.

## 4. When to upgrade

Supabase Pro adds daily backups, and point-in-time recovery is available on top.
Once a kindergarten is paying you, that cost is trivially justified — this
script is the stopgap until then, not the destination.
