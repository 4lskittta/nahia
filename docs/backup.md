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

`backup:sql` needs `pg_dump` **of the same major version as the server or
newer** — it refuses to dump a newer server, and Supabase runs Postgres 17 while
Ubuntu 24.04 ships client 16. Until that is resolved locally, use
`restore:rehearsal` below, which uses `psql` and has no such check.

Both need the connection string in `.env.local`. It is behind the **Connect**
button at the top of the project page (not Settings → Database any more), and
on a machine without IPv6 you must choose **Session pooler** — Direct connection
is IPv6-only, and Transaction pooler does not hold a session for the whole
operation.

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

## 2b. Copying a whole project (the one that actually works here)

```bash
node --env-file=.env.local scripts/restore-rehearsal.mjs          # dry run
node --env-file=.env.local scripts/restore-rehearsal.mjs --apply
```

Needs `SUPABASE_DB_URL` (source) and `RESTORE_DB_URL` (target, already migrated)
in `.env.local`. It wipes the target first, so point it only at a scratch
project. Uses `psql` COPY, so the client/server version gap does not matter.

Two things the first rehearsal taught us, both now handled:

- **`auth.users` has generated columns** (`confirmed_at`), and `COPY` rejects a
  table if one is named. That single failure cascaded: no users meant no
  profiles, and 16 more tables failed behind it. The column list now excludes
  generated columns.
- **Our own trigger vetoed the restore.** `absence_notices`' no-backdating check
  from migration 0015 is right for a parent and wrong for a restore — it refused
  the history it was meant to protect. The load now runs with
  `session_replication_role = replica`, which defers triggers and FK checks.

The general lesson: **a restore is not ordinary writing.** Any rule that guards
the present will fight the past coming back, and you only find out by rehearsing.

---

## 3. Test the restore — actually do this

Once, before the first paying customer, and after any change to this script:

1. Create a second, empty Supabase project (the free tier allows this)
2. Run every migration in `supabase/migrations/` in order, `0001` … `0016`
3. Copy the data in:

   ```bash
   node --env-file=.env.local scripts/restore-rehearsal.mjs --apply
   ```

   It prints a per-table `copied/source` count; every line must match.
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
