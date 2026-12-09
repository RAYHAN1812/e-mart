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

## Environments

| Environment | URL                                                                       | Database                              |
| ----------- | ------------------------------------------------------------------------- | ------------------------------------- |
| Local       | http://localhost:3000                                                     | Docker (`pnpm local`)                 |
| Staging     | `e-mart-git-staging-…vercel.app` (Vercel preview of the `staging` branch) | Supabase project `sadid-mart-staging` |
| Production  | https://sadidmartbd.com                                                   | Supabase project `sadid-mart-prod`    |

## First deployment steps

1. **Supabase** (owner signs in): create `sadid-mart-staging` in Singapore. Run the migrations
   (`supabase db push`) and `supabase/seed.sql`. Do not load the sample catalogue in production.
2. **Vercel** (owner signs in): import `RAYHAN1812/e-mart`, framework Next.js, function region Singapore (`sin1`).
3. **Environment variables** in Vercel > Settings > Environment Variables (see `.env.example`). Server-only keys
   (`SUPABASE_SECRET_KEY`, payment, courier, `META_CAPI_ACCESS_TOKEN`) must not start with `NEXT_PUBLIC_`.
4. Deploy the `staging` branch, run the TESTING.md checklist against it.
5. With the owner's approval, create the production Supabase project and promote to production.

## Pointing sadidmartbd.com at Vercel (owner approves first)

1. Vercel > Project > Settings > Domains: add `sadidmartbd.com` and `www.sadidmartbd.com`; set `www` to redirect to the bare domain.
2. In Porkbun > Domain Management > DNS for sadidmartbd.com, remove the parking records (the `l.ink` link page),
   then add exactly the records Vercel shows. Typically:
   - `A` record, host blank (apex), value `76.76.21.21`
   - `CNAME` record, host `www`, value `cname.vercel-dns.com`
3. Wait for Vercel to show "Valid Configuration" and issue HTTPS (minutes to a few hours).
4. Set `NEXT_PUBLIC_SITE_URL=https://sadidmartbd.com` and redeploy.
5. Update callback URLs: Supabase Auth site URL, payment IPN/return URLs, Steadfast and Pathao webhooks:
   - `https://sadidmartbd.com/api/webhooks/steadfast` (Bearer token = `STEADFAST_WEBHOOK_TOKEN`)
   - `https://sadidmartbd.com/api/webhooks/pathao` (secret = `PATHAO_WEBHOOK_SECRET`)
6. Verify the live URL loads over HTTPS before calling the deploy done.

Email: if you want `info@sadidmartbd.com`, Porkbun email forwarding or a mail provider needs MX records; keep them when
changing the web records.

## Rollback

Vercel > Deployments > pick the last good deployment > "Promote to Production". Database migrations are additive,
so an app rollback doesn't need a database rollback.
