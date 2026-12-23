// Sets up the first owner and the name of a NEW, empty store.
//
//   DATABASE_URL=postgresql://... node scripts/new-store/init.mjs --name "My Shop" --prefix MS --owner-email owner@example.com
//   ... --apply --i-have-approval      writes it (without these flags it only shows what it would do)
//
// Before this: the store's database has all updates applied (apply-migrations.mjs) and supabase/seed.sql has run, and the
// owner has signed up or been invited in Supabase Auth with the email given here. This script sets no password and sends
// nothing. It refuses to touch a store that already has orders, customers, products or staff.
import pg from "pg";
import { emptyStoreProblems, newStoreBrand } from "./rules.mjs";

const args = process.argv.slice(2);
const value = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const apply = args.includes("--apply");
if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL to the new store's database address. It is not printed.");
  process.exit(2);
}
if (apply && !args.includes("--i-have-approval")) {
  console.error("--apply also needs --i-have-approval.");
  process.exit(2);
}
const parsed = newStoreBrand({ name: value("--name"), prefix: value("--prefix"), ownerEmail: value("--owner-email") });
if (parsed.problems.length) {
  console.error(`- ${parsed.problems.join("\n- ")}`);
  process.exit(2);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const count = async (sql) => (await client.query(sql)).rows[0].n;
  const problems = emptyStoreProblems({
    orders: await count("select count(*)::int n from public.orders"),
    customers: await count("select count(*)::int n from public.customers"),
    products: await count("select count(*)::int n from public.products"),
    staff: await count("select count(*)::int n from public.staff_members"),
  });
  const owner = (await client.query("select id from auth.users where lower(email) = $1", [parsed.ownerEmail])).rows[0];
  if (!owner)
    problems.push(`${parsed.ownerEmail}: no sign-in account with this email. Invite the owner in Supabase Auth first.`);
  if (!(await count("select count(*)::int n from public.roles where key = 'super_admin'")))
    problems.push("The roles are missing: run supabase/seed.sql first.");
  if (problems.length) {
    console.error(`- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(
    `Store "${parsed.brand.name}", order prefix ${parsed.brand.orderNumberPrefix}, first Super Admin ${parsed.ownerEmail}.`,
  );
  if (!apply) {
    console.log("Dry run: nothing was written. Add --apply --i-have-approval.");
    process.exit(0);
  }
  await client.query("begin");
  await client.query("update public.settings set value = value || $1::jsonb where key = 'brand'", [
    JSON.stringify(parsed.brand),
  ]);
  await client.query(
    "insert into public.staff_members (user_id, role_id, active) select $1, id, true from public.roles where key = 'super_admin'",
    [owner.id],
  );
  await client.query("commit");
  console.log("Done. Sign in at /admin and finish the store in Settings.");
} finally {
  await client.end();
}
