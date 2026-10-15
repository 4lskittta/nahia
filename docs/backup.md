# Backup and restore

Supabase's free tier has **no point-in-time recovery**. Once a real kindergarten
keeps a year of attendance, photographs and messages in this project, losing it
is not an inconvenience — it is the end of the business and a betrayal of the
school's trust. Treat this page as the most important operational document here.

**An untested backup is not a backup.** Step 3 is the one people skip.

---

## 1. Take a backup

Two commands. **Run both** — neither is sufficient alone.

```bash
npm run backup:db              # every table + auth.users  → files you can restore
npm run backup -- --photos     # the image files
```

| | `backup:db` | `backup --photos` |
| --- | --- | --- |
| Application tables | ✅ | ✅ (as JSON) |
| **auth.users / logins** | ✅ | ❌ |
| Storage image files | ❌ | ✅ |
| Schema, RLS, policies | from `supabase/migrations/` (in git) | same |

**`backup:db` is the one that restores.** The JSON export has every row but no
`auth.users`, and `profiles.id` references those ids — which Supabase's admin
API cannot recreate with a chosen value. A JSON-only restore therefore loads no
profiles and nobody can log in. Keep it for reading data and for the photos.

Both need `SUPABASE_DB_URL` in `.env.local`: the project page's **Connect**
button → **Session pooler** → URI, with `[YOUR-PASSWORD]` replaced. Session
pooler, not Direct connection, on any machine without IPv6.

Run them **weekly**, and always **before a migration**. Keep copies off this
machine — `backups/` is git-ignored because it holds children's names and faces.

## 2. Restoring

```bash
npm run restore:db -- backups/db-<stamp>            # dry run
npm run restore:db -- backups/db-<stamp> --apply
```

Into a project that has already had every migration applied. `RESTORE_DB_URL`
names the target, and the script refuses to run if that is production. It
deletes the target's rows first, then loads and verifies a row count per table.

Two things the first rehearsal taught us, both now handled:

- **`auth.users` has generated columns** (`confirmed_at`), and `COPY` rejects a
  table if one is named. That single failure cascaded: no users meant no
  profiles, and 16 further tables failed behind it.
- **Our own trigger vetoed the restore.** `absence_notices`' no-backdating check
  from migration 0015 is right for a parent and wrong for a restore — it refused
  the history it exists to protect. Loads now run with
  `session_replication_role = replica`.

The general lesson: **a restore is not ordinary writing.** Any rule that guards
the present will fight the past coming back, and only a rehearsal finds it.

> `pg_dump` would be the conventional tool, but it refuses to dump a server
> newer than itself — Supabase runs Postgres 17, Ubuntu 24.04 ships client 16.
> These scripts use `psql` COPY, which has no such check and keeps working when
> Supabase upgrades.

## 3. Test the restore — actually do this

Once, before the first paying customer, and after any change to this script:

1. Create a second, empty Supabase project (the free tier allows this). **This
   is a test target, not a backup** — delete it afterwards. Your backup is the
   folder under `backups/`, which is why it must be copied somewhere safe.
2. Run every migration in `supabase/migrations/` in order, `0001` … `0016`
3. Load a real backup folder into it:

   ```bash
   npm run restore:db -- backups/db-<stamp> --apply
   ```

   It prints a per-table `loaded/expected` count; every line must match.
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
