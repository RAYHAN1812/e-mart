# Move the shop database to the new Supabase project (Singapore)

Nothing here changes the live shop until step 5 (switching Vercel), which needs your approval.
Run steps 1 to 4 on your computer (Mac/Linux terminal, or WSL on Windows). You need: `psql` and `pg_dump`
(PostgreSQL 15+ client), Node 20+, and a copy of the repo (`git clone`, then `pnpm install`).

Put this whole `db-move` folder inside your repo clone (for example `~/e-mart/db-move`) and run everything from there,
so the scripts find the packages. Do not commit it.

## Before you start
1. Create the new Supabase project in **Singapore (ap-southeast-1)**, Pro plan. Save its database password.
2. Copy `env.example` to `env.sh`, fill in the values (comments inside say where each one is found), then run `source env.sh`.
   Keep `env.sh` private and never commit it.

## Steps
1. `./01-backup.sh` : saves the live database to a dated file (a full backup you can restore from).
2. `./02-copy-data.sh` : builds the new database (all repo migrations, including the 2 new ones) and copies every table and login account.
3. `node 03-copy-storage.mjs` : copies product images and other uploaded files, bucket by bucket.
4. `node 04-verify.mjs` : compares row and file counts old vs new. Every line must say OK.

Then send Claude the output of step 4. Claude prepares the switch (step 5: Vercel variables, redeploy, test order)
and asks for your approval first. The old database is left untouched, so going back means switching the variables back.

Orders placed between step 2 and step 5 are not in the new database. To avoid losing any, step 5 starts with a few minutes
of paused ordering and a final re-run of steps 2 to 4.
