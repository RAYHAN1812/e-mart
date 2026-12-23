# Backup and recovery

Two independent copies protect the shop: Supabase's own daily backups, and a locked copy you make yourself with
`pnpm backup`. A backup counts only after a restore from it has been checked, so this guide covers both.

## What is backed up where

| Data                                                 | Supabase daily backup (Pro)     | `pnpm backup`                                  |
| ---------------------------------------------------- | ------------------------------- | ---------------------------------------------- |
| Orders, customers, products, settings, staff, stock  | Yes, last 7 days                | Yes, for as long as you keep the folder        |
| Sign-in accounts (staff and customers)               | Yes                             | Yes, passwords stay hashed                     |
| Pictures and other uploaded files                    | **No**, only their file details | Yes, pictures deleted in the shop are kept too |
| Someone deletes the Supabase project or loses access | The backups go with it          | Safe, it is on your own disk                   |
| Code                                                 | GitHub                          | GitHub                                         |
| Vercel environment variables                         | Not backed up by either         | Keep them in the shop's password manager       |
| Who is signed in right now, request counters         | Yes                             | No, on purpose: everyone signs in again        |

Supabase facts checked on 22 December 2026:
[backups](https://supabase.com/docs/guides/platform/backups),
[moving a project](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

**How much could be lost.** With daily backups, up to 24 hours of orders. Supabase's paid point-in-time recovery brings
that down to about 2 minutes (roughly $100 a month for 7 days in December 2026). It is not switched on, and buying it is
the owner's decision. Running `pnpm backup database` more often is the free way to shorten the gap.

## Set it up once (about 10 minutes)

1. On the computer that will hold the backups: Node.js 22 or newer, this project, and either PostgreSQL's own tools
   (`pg_dump`, `psql`) in the same or a newer major version than the shop's database, or Docker Desktop. With Docker
   the tool picks the right version by itself.
2. Create `.env.backup.local` in the project folder. Git ignores it.

   ```
   # Supabase > Connect > Session pooler. Put the database password in place of [YOUR-PASSWORD].
   BACKUP_DATABASE_URL=
   # At least 16 characters. Without it nobody can open the backup, including you.
   BACKUP_PASSPHRASE=
   # Where backups go. Must be outside the project folder.
   BACKUP_DIR=
   # Pictures: the project address and a secret key (Supabase > Settings > API keys).
   BACKUP_SUPABASE_URL=
   BACKUP_SUPABASE_SECRET_KEY=
   ```

3. Save the passphrase in the shop's password manager, away from the backup itself.
4. Run `pnpm backup`, then `pnpm backup:restore <the new folder> --check`.

**Never** put a backup on GitHub (this repository is public), in Supabase Storage, or on a shared drive that anyone
with the link can open. The database file is encrypted (AES-256-GCM). The pictures are plain files, because they are
already public on the website.

## Every day

Windows Task Scheduler: Create Basic Task > Daily > Start a program. Program `cmd`, arguments
`/c cd /d C:\path\to\e-mart && pnpm backup >> C:\path\to\backup.log 2>&1`. On a Mac or Linux use cron.

A good rhythm: keep 14 daily copies and one per month for a year, with one copy on a second disk. The tool never deletes
old copies. Check `backup.log` once a week; a finished backup ends with "done:" and has no `.partial` folder.

`pnpm backup` only reads. It takes one frozen picture of the database while the shop keeps selling, opens the finished
file again, and compares it before calling it done.

## Practise a restore (every three months)

1. `pnpm backup:restore <folder> --check` opens the file and compares it with its list. It changes nothing.
2. For a full rehearsal, create an empty database (a new Supabase project, or Postgres on your computer with
   `supabase/tests/supabase-shim.sql` loaded), set `RESTORE_DATABASE_URL`, and run `pnpm backup:restore <folder>`.
3. It must end with "all the same". Write the date and the result down, then delete the practice copy: it holds real
   customer details.

The tool refuses the database the backup came from and any database that isn't empty, and it loads everything in one
step: if anything fails, nothing is kept.

## Recover after a real loss

First find out what is wrong. A bad deployment needs a rollback, not a restore: see [DEPLOYMENT.md](DEPLOYMENT.md).

**A mistake inside the last 7 days** (Supabase > Database > Backups > Restore)

1. Pause ordering in Admin > Settings > Backup & maintenance, so new orders aren't lost in the restore.
2. Run `pnpm backup` now. It keeps what was sold since the last daily backup.
3. Restore the chosen day. The shop is offline while Supabase works, longer for a bigger database.
4. Add orders placed after that day by hand from the copy made in step 2, then reopen ordering.

**The project is gone, or can't be trusted**

1. Create a new Supabase project in Singapore with the same Postgres version. Don't run migrations or the seed.
2. In `.env.backup.local` set `RESTORE_DATABASE_URL`, `RESTORE_SUPABASE_URL` and `RESTORE_SUPABASE_SECRET_KEY` to the
   new project.
3. `pnpm backup:restore <newest db folder>`, then `pnpm backup:restore <media folder> --media`.
4. Supabase > Authentication > URL Configuration: site URL `https://sadidmartbd.com` and the redirect address
   `https://sadidmartbd.com/auth/callback`. Set up the email sender again if you use your own.
5. Vercel > Settings > Environment Variables: change `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`, then redeploy. The addresses are built into the
   pages, so a redeploy is required.
6. Check: `/api/health` answers 200, sign in to the admin, open the newest order, open a product with pictures, and send
   one test order only if the owner agrees.
7. Courier webhooks keep their addresses, so nothing changes at Steadfast or Pathao. Press "Check status" on parcels
   booked after the backup was made.

## What has been measured

On 22 December 2026, on a test computer and with made-up data only. The live shop was not touched.

| Test                                                   | Result                                                            |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| Sample shop, backed up and restored                    | 71 tables and 137 definitions identical; the same pages open      |
| Compared again with a separate tool (`pg_dump` + diff) | No differences                                                    |
| 50,000 orders (273 MB database)                        | Backup 13 s, 23 MB file; restore and comparison 15 s              |
| Restore interrupted, wrong passphrase, damaged file    | Refused; the target stays empty                                   |
| Pictures                                               | Uploaded, downloaded and compared by checksum; repeat copies none |

Recovery with a new project is an **estimate**: 1 to 2 hours, most of it creating the project, changing settings and
checking. It has never been done with the live shop. The live project's own backup list
(Supabase > Database > Backups) has to be checked by the owner.
