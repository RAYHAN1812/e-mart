# Run Pasara on your computer

This runs the full shop and admin on your own computer with sample products and 48 sample
orders. Nothing here needs a domain, a Supabase account or payment keys. It is for trying
the site out and for development only.

## What you need (install once)

1. **Docker Desktop**: https://www.docker.com/products/docker-desktop/
   Open it after installing and wait until it says it is running.
2. **Node.js 22 (LTS)**: https://nodejs.org/
3. **pnpm**: open a terminal (PowerShell on Windows, Terminal on Mac) and run
   `corepack enable`. If that is refused, run `npm install -g pnpm` instead.

## Start it

Unzip `pasara-source.zip`, open a terminal in the `pasara` folder, then run:

```bash
pnpm install     # first time only, takes a few minutes
pnpm local
```

The first start downloads the database images (about 150 MB). When you see
"Pasara is running on your computer", open:

- Shop: http://localhost:3000
- Admin: http://localhost:3000/admin
  - Email `owner@pasara.local`, password `local-dev-password` (Super Admin)
- Customer account: http://localhost:3000/account/login
  - Email `shopper@pasara.local`, password `local-dev-password`

Every local account uses the password `local-dev-password`. Real sign-in uses Supabase once
it is connected.

Press **Ctrl+C** in the terminal to stop the website.

## Everyday commands

| Command            | What it does                                                   |
| ------------------ | -------------------------------------------------------------- |
| `pnpm local`       | Starts the database, the local sign-in service and the website |
| `pnpm local:stop`  | Stops the database container (your data is kept)               |
| `pnpm local:reset` | Deletes local data and rebuilds the sample data                |

## If something goes wrong

- **"Docker is not running"**: open Docker Desktop and wait for it to finish starting.
- **Port already in use** (3000, 54321, 54322 or 54331): close the other program using it,
  or restart your computer, then run `pnpm local` again.
- **The page shows no products**: run `pnpm local:reset`, then `pnpm local`.
- To see database messages: `docker compose logs`.

## What is not live yet

Online payments, couriers, emails and SMS need real accounts and keys. They show as
"not connected" in Admin, Settings until the keys are added. Uploading product images and
emailing staff invites need Supabase, so they do not work in the local setup.
