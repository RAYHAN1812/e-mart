# Setting up another store

Each store gets its own Supabase project, its own Vercel project and its own domain. Nothing is shared except the code.
Creating the projects costs money and needs the owner's yes. Nothing below touches Sadid Mart.

1. **Supabase:** create a project (Singapore). Keep its database address (Connect > connection string) and its API keys private.
2. **Updates:** `DATABASE_URL=... node scripts/release/apply-migrations.mjs` (dry run), then add `--apply --i-have-approval --expect-host <the new project's reference>`.
   The direct and the shared (pooler) address both work. Sadid Mart's project and its old copy are always refused, dry runs included.
3. **Starting settings:** paste `supabase/seed.sql` into the SQL editor and run it. It creates roles, permissions, delivery zones,
   texts and a neutral store named "My Store". No product, customer or order data is added.
4. **Owner:** in Supabase > Authentication, invite the owner's email. Then
   `DATABASE_URL=... node scripts/new-store/init.mjs --name "Shop name" --prefix AB --owner-email owner@example.com` (dry run), and add
   `--apply --i-have-approval --expect-host <the new project's reference>`. It names the store, sets the order prefix and makes that account the Super Admin. It refuses a
   store that already has orders, customers, products, categories, staff, saved settings or a filled-in brand, sets no password and sends nothing.
5. **Vercel:** a new project from the same repository, region `sin1`. Set the variables in `.env.example`: the store's own
   `NEXT_PUBLIC_SITE_URL`, Supabase address and keys, and its own courier and FraudChecker keys. Never reuse another store's keys.
   Staging: `SITE_INDEXABLE=false`. Add the domain, then deploy by hand.
6. **Finish in Admin > Settings:** logo, colours, contact details, search wording, delivery charges, couriers, tracking.
7. **Check:** `/api/health` is 200, a product, the checkout and the admin sign-in work, and `/robots.txt` says what you intend.

The last active Super Admin cannot be switched off, demoted or deleted. To hand a store over, make the new owner a Super Admin
first, then change the old one. The database owner (the `postgres` login in the SQL editor) can override on purpose in one
transaction: `begin; set local app.allow_last_super_admin_change = 'on'; ...; commit;`. Nobody signed in through the website can.
