# Watching the shop, and what to do when something is wrong

## Where to look

| Question                              | Where                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Is the shop up?                       | `https://sadidmartbd.com/api/health`: 200 = the shop reads its database, 503 = it can't                             |
| What went wrong lately?               | Admin > Settings > Performance > "Problems in the last 30 days" (staff with `audit.read`)                           |
| Who changed what?                     | Admin > Audit log (`audit.read`)                                                                                    |
| How is the shop selling?              | Admin > Reports (`reports.read`). What each figure means is at the bottom of that page                              |
| What was this customer told?          | Admin > the order > "Message to the customer"                                                                       |
| Full technical log                    | Vercel > project > Logs (search for `problem` or the path). Supabase > Logs for database and sign-in                |
| Are sign-ins being guessed?           | Supabase > Logs > Auth, and the limits listed in Settings > Security & access                                       |
| How fast are pages for real visitors? | Search Console > Core Web Vitals, or Vercel > Speed Insights. The shop's code sends nothing to Speed Insights today |

**Uptime alert (free, owner sets it up):** point any uptime service at `/api/health` every 5 minutes and let it mail you.
The address says nothing about the shop and asks the database at most once every 5 seconds.

## What ends up in the problem list

`noteProblem()` in `src/lib/monitor.ts` writes one line per problem per day with a counter, and the same line to the
server log. It records:

- page errors (`src/instrumentation.ts`: the page pattern and an error number, never the address the visitor opened)
- orders, totals and drafts that failed because of the server, not because of a normal refusal such as "out of stock"
- courier bookings that failed, courier webhooks that couldn't be saved
- Steadfast and FraudChecker lookups that failed or were limited

Phone numbers, emails, keys, addresses and ids are removed before saving (`cleanMessage`, tested in
`src/lib/monitor.test.ts`). Rows disappear after 30 days, and at most 200 different ones are kept per day.

## Common problems

| What you see                                             | Likely reason                                                                            | What to do                                                                                                                             |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/health` answers 503                                | Supabase is down, paused, or its keys changed                                            | Check status.supabase.com, then the project page. Saved pages keep working meanwhile                                                   |
| Checkout says the total can't be loaded                  | The customer's connection, or the database                                               | It retries by itself. If many report it, look at `/api/health`                                                                         |
| "Something went wrong" page with a number                | A page error                                                                             | Search the number (digest) in Vercel > Logs                                                                                            |
| Nobody can order                                         | Ordering is paused                                                                       | Settings > Backup & maintenance > Pause new orders (Super Admin only)                                                                  |
| Courier booking failed                                   | The reason is shown on the order. 401 = keys, "Account is not active" = Steadfast's side | Settings > Courier integrations shows missing or badly pasted keys. Fix, then book again on the order. A second live parcel is refused |
| Booking says "no answer"                                 | The courier may or may not have accepted it                                              | Look for the order number in the courier's own panel before you retry                                                                  |
| Parcel status doesn't move                               | The webhook isn't arriving                                                               | "Check status" on the order; then compare the webhook address and secret, see [INTEGRATIONS.md](INTEGRATIONS.md)                       |
| Delivery history shows "limit reached"                   | The provider's own limit, or ours (30 an hour)                                           | Wait. Failures are forgotten after 1 minute, limits after 15. Orders are never refused because of this                                 |
| An edit in the admin isn't visible in the shop           | The page is refreshed in the background                                                  | Reload once. Settings > Performance > "Refresh the storefront now" clears all saved pages                                              |
| The build on Vercel fails with "Product list" or similar | The build couldn't read the database                                                     | Nothing changed for visitors, the old version stays. Fix the keys or wait, then redeploy                                               |
| "Too many attempts"                                      | A request limit (`src/lib/limits.ts`)                                                    | Wait the time shown. Network limits are high because many mobile customers share one address                                           |

## Every week

1. Problem list: anything new or growing?
2. `backup.log`: a "done:" line for every day.
3. Orders stuck in pending, and parcels without news for three days (Admin > Couriers).

## Every three months

Practise a restore ([BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md)), remove staff who left, run `pnpm audit --prod`, and look at
the request limits against real numbers.

## If a key may have leaked

1. Make a new key at the provider, put it in Vercel (Sensitive, Production), redeploy, check that it works.
2. Only then delete the old key. For Supabase: Settings > API keys > create a new secret key, then disable the old one.
3. Look at the audit log and the provider's log for the time since the leak.
