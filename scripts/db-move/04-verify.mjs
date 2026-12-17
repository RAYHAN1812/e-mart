// Compares row counts of every public table, user counts and file counts between old and new.
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
const need = (k) => process.env[k] || (console.error(`Missing ${k}. Run: source env.sh`), process.exit(1));
const q = async (url, sql) => {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { return (await c.query(sql)).rows; } finally { await c.end(); }
};
let bad = 0;
const line = (name, a, b) => { const ok = String(a) === String(b); if (!ok) bad++; console.log(`${ok ? "OK  " : "FAIL"} ${name}: old ${a}, new ${b}`); };
const OLD = need("OLD_DB_URL"), NEW = need("NEW_DB_URL");
const tables = (await q(OLD, "select tablename from pg_tables where schemaname='public' and tablename<>'hit_rate_limit' order by 1")).map((r) => r.tablename);
for (const t of tables) {
  const [a] = await q(OLD, `select count(*)::int n from public."${t}"`);
  const [b] = await q(NEW, `select count(*)::int n from public."${t}"`).catch(() => [{ n: "missing" }]);
  line(`public.${t}`, a.n, b.n);
}
for (const t of ["users", "identities"]) {
  const [a] = await q(OLD, `select count(*)::int n from auth.${t}`);
  const [b] = await q(NEW, `select count(*)::int n from auth.${t}`);
  line(`auth.${t}`, a.n, b.n);
}
const count = async (url, key) => {
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data } = await db.storage.listBuckets();
  const out = {};
  const walk = async (bk, prefix = "") => {
    let n = 0;
    for (let o = 0; ; o += 100) {
      const { data: l } = await db.storage.from(bk).list(prefix, { limit: 100, offset: o });
      if (!l?.length) break;
      for (const e of l) n += e.id === null ? await walk(bk, prefix ? `${prefix}/${e.name}` : e.name) : 1;
      if (l.length < 100) break;
    }
    return n;
  };
  for (const b of data ?? []) out[b.id] = await walk(b.id);
  return out;
};
const [so, sn] = [await count(need("OLD_SUPABASE_URL"), need("OLD_SERVICE_KEY")), await count(need("NEW_SUPABASE_URL"), need("NEW_SERVICE_KEY"))];
for (const k of Object.keys(so)) line(`storage ${k}`, so[k], sn[k] ?? "missing");
console.log(bad ? `\n${bad} difference(s). Do not switch yet; send this output to Claude.` : "\nAll counts match. Ready for step 5.");
process.exit(bad ? 1 : 0);
