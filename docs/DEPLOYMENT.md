# Deployment

Domain: **sadidmartbd.com**, registered at Porkbun. Path: GitHub (`RAYHAN1812/e-mart`) → Vercel → Supabase.
Nothing is deployed to production and no DNS record changes without the owner's approval.

## Hosting options compared

Prices checked December 2026; confirm on each provider's pricing page before buying.

|                       | Vercel + Supabase (recommended)                                                                                                               | Other managed (Netlify / Cloudflare + Supabase) | Singapore VPS (DigitalOcean, Vultr, Linode)                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| Monthly cost to start | Vercel Pro $20 + Supabase Pro $25 = about $45. (Vercel Hobby is free but for non-commercial use only; Supabase Free pauses after 7 idle days) | Similar: about $19–25 hosting + Supabase        | $6–24 for the server; database on the same box or Supabase |
| Next.js 16 support    | Native, all features (cache components, image optimisation, ISR)                                                                              | Adapters; some features lag or need work        | Full, but you run `next start` behind Nginx/Caddy yourself |
| Latency to Bangladesh | Edge network + functions in Singapore (`sin1`), database in Singapore                                                                         | Good edge; functions region varies              | Singapore is about 40–60 ms from Dhaka                     |
| Operations            | None: deploy on push, previews per branch, rollbacks in one click                                                                             | Low                                             | You patch the OS, run backups, renew TLS, monitor uptime   |
| Scaling for sale days | Automatic                                                                                                                                     | Automatic                                       | Manual resize                                              |
| Backups               | Supabase daily backups on Pro, point-in-time as an add-on                                                                                     | Same (Supabase)                                 | Your own scripts                                           |

**Recommendation:** Vercel Pro + Supabase Pro in Singapore (`ap-southeast-1`). It fits Next.js 16 best, has
staging previews built in, and needs no server maintenance. Start on free tiers for staging; move to paid
plans just before launch, with the owner's approval.

## Where everything runs

| Environment | Website                                                                              | Database                                   |
| ----------- | ------------------------------------------------------------------------------------ | ------------------------------------------ |
| Local       | http://localhost:3000 (`pnpm local`)                                                 | Docker, made-up data                       |
| Preview     | Vercel builds one per branch; it has no database settings, so it shows an empty shop | none                                       |
| Live        | https://sadidmartbd.com (Vercel project `sadid-mart`, Singapore)                     | Supabase project `e-mart` (Pro, Singapore) |

There is no staging copy with data. One needs a second Supabase project, which the owner has to approve.

## Putting a change live

Merging, running a database update and deploying each need the owner's yes. For Sadid Mart, the one-time brand update in
`supabase/data-updates` must run before the first deploy that has neutral defaults.

1. The pull request is green: types, lint, formatting, unit tests, build, browser tests (checkout included), database tests, secret
   scan, database-update rules and `pnpm audit`. What each one covers: [TESTING.md](TESTING.md).
2. Take a backup: `pnpm backup database`.
3. **Database updates first**, one file at a time, in name order. Each update works with the old website too.
4. Merge in the order given in the pull requests.
5. Vercel > Deployments > Create Deployment > branch `main`, environment Production. Merging alone doesn't deploy.
   The build reads the database; if it can't, it fails and the old version stays live.
6. Check: `/api/health` is 200; home, one product, one landing page and the checkout open; the admin opens an order;
   Settings > Performance shows no new problem. Don't place a real order without the owner.

## Several stores from one code base

The code is shared; each store is its own Vercel project and its own Supabase project, with its own accounts, data and
credentials. A store's name, contact details, colours, search wording, hidden categories and texts live in its own database
(Admin > Settings), never in the code: a test fails if `src` names a store. Setting up another store:
[NEW_STORE.md](NEW_STORE.md).

- **Which updates has a store had?** `schema_migrations` records each update file by name and fingerprint (SHA-256 with LF line
  endings, so text pasted from Windows matches). `scripts/release/apply-migrations.mjs` compares the files with that record.
  The default is a **dry run** that changes nothing and lists what is pending. It stops, applying nothing, when a file was edited
  after use, an applied file is gone, a name appears twice, or a new file sorts before one already applied.
- **Applying** needs `--apply --i-have-approval --expect-host <part of that store's database host>` and `DATABASE_URL` of that one
  store, from your own computer. The script prints the host (never the password) and refuses when it does not match, so an address of
  another store pasted by mistake changes nothing. It runs each
  file in its own transaction and records it. It is never run by CI or by a deploy.
- **A store set up before tracking** (Sadid Mart): run `20261230000100_schema_migrations.sql` once in the SQL editor, then
  `apply-migrations.mjs --baseline <last update it has>` as a dry run, check the list, then add
  `--verified-through <same file name> --apply --i-have-approval --expect-host ...`. A baseline records what you say is already
  in the store; the script cannot check it, and it may not include the tracking file or anything after it. Never assume: confirm in
  Supabase that every listed update really is applied (a missing one must be run, not recorded). Nothing is recorded for Sadid Mart
  until its owner has confirmed that list.
- **Release order for any store:** back up, database updates, merge, deploy by hand, check. A staging store comes first
  (its `SITE_INDEXABLE=false` keeps search engines out).

## Database updates

- Each file in `supabase/migrations` says at the top what it does and how to undo it. Never edit a file that is on `main`; add a
  new one. `pnpm check:repo` refuses edited files, and refuses statements that delete data unless the line carries
  `-- destructive: approved by the owner on YYYY-MM-DD`.
- Paste the whole file in Supabase > SQL Editor and press Run. "Success. No rows returned" means it worked. An error means nothing
  was kept, as long as the file was run as a whole. Running a file twice does no harm: it changes nothing, or stops with "already
  exists".
- Windows adds invisible line-ending characters when pasting. That is harmless, but comparing function fingerprints must
  ignore them.
- Write the date in the table in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## Settings on Vercel

`.env.example` lists every variable the code reads and what it is for. Keep the values in the shop's password manager too:
Vercel can't show a Sensitive value again.

## Pointing sadidmartbd.com at Vercel (owner approves first)

1. Vercel > Project > Settings > Domains: add `sadidmartbd.com` and `www.sadidmartbd.com`; set `www` to redirect to the bare domain.
2. In Porkbun > Domain Management > DNS for sadidmartbd.com, remove the parking records (the `l.ink` link page),
   then add exactly the records Vercel shows. Typically:
   - `A` record, host blank (apex), value `76.76.21.21`
   - `CNAME` record, host `www`, value `cname.vercel-dns.com`
3. Wait for Vercel to show "Valid Configuration" and issue HTTPS (minutes to a few hours).
4. Set `NEXT_PUBLIC_SITE_URL=https://sadidmartbd.com` and redeploy.
5. Update callback URLs: Supabase Auth site URL, Steadfast and Pathao webhooks:
   - `https://sadidmartbd.com/api/webhooks/steadfast` (Bearer token = `STEADFAST_WEBHOOK_TOKEN`)
   - `https://sadidmartbd.com/api/webhooks/pathao` (secret = `PATHAO_WEBHOOK_SECRET`)
6. Verify the live URL loads over HTTPS before calling the deploy done.

Email: if you want `info@sadidmartbd.com`, Porkbun email forwarding or a mail provider needs MX records; keep them when
changing the web records.

## Going back

- **Website:** Vercel > Deployments > the last good one > Instant Rollback. It takes seconds and doesn't touch the database. After
  that, a new deployment doesn't get the domain until you promote one
  ([Vercel's guide](https://vercel.com/docs/instant-rollback)).
- **Database:** updates only add things, so the older website keeps working with the newer database. If one has to be undone,
  use the rollback note at the top of its file.
- **Data that was changed or deleted by mistake:** [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md).
