// Load test for a practice copy of the shop: many shoppers at once, then how long the answers took.
// It places orders, so it only runs against this computer or a staging address, never the live shop.
//   node scripts/load/run.mjs --stages 10x20,50x20,100x20 [--mix mixed|browse|checkout|landing|admin] [--think 0] [--out result.json]
// 10x20 means 10 shoppers for 20 seconds. --think is the pause in seconds between two pages (0 finds the limit).
// Needs a built app (APP_DIR, default: here) running on --base, with the practice database behind it. See docs/LOAD_TEST.md.
import { randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";
import { createServerClient } from "@supabase/ssr";
import pg from "pg";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const base = new URL(arg("base", "http://localhost:3100"));
const dbUrl = process.env.LOAD_DB_URL ?? "postgresql://postgres@localhost:54322/sadid_load";
const mix = arg("mix", "mixed");
const think = Number(arg("think", "0")) * 1000;
const stages = arg("stages", "10x15")
  .split(",")
  .map((s) => s.split("x").map(Number));
if (base.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(base.hostname)) {
  console.error("This test places orders. It only runs against an app on this computer.");
  process.exit(1);
}

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
if (!(await db.query("select current_database() as d")).rows[0].d.includes("load")) {
  console.error("Use the practice database from scripts/load/large-shop.sql (its name contains 'load').");
  process.exit(1);
}
const products = (
  await db.query(`select p.slug::text as slug, v.id as variant, v.price::int as price, split_part(p.name, ' ', 2) as word
                    from products p join product_variants v on v.product_id = p.id where p.slug::text like 'load-%' and v.price > 0`)
).rows;
const categories = (await db.query("select slug::text as slug from categories where is_active")).rows.map(
  (r) => r.slug,
);
const landing = (await db.query("select slug from landing_pages where is_published")).rows.map((r) => r.slug);
const numbers = (await db.query("select number from orders order by random() limit 2000")).rows.map((r) => r.number);
const count = async () => (await db.query("select count(*)::int as n from orders")).rows[0].n;
const reserved = async () => Number((await db.query("select sum(reserved) as n from inventory_levels")).rows[0].n);
await db.query("delete from rate_limits; delete from device_order_locks");

/** Server actions are called by id. The build writes the list of ids next to the compiled app. */
const actions = Object.fromEntries(
  Object.entries(
    JSON.parse(readFileSync(join(process.env.APP_DIR ?? ".", ".next/server/server-reference-manifest.json"), "utf8"))
      .node,
  ).map(([id, a]) => [a.exportedName, id]),
);

// Idle connections close after 4 seconds, just before the server closes them itself, as a browser would notice.
const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity, timeout: 4000 });
const failures = {}; // why requests failed
const samples = []; // [kind, milliseconds, ok]
let recording = false;

function send(kind, path, { method = "GET", body, headers = {}, jar }) {
  const started = performance.now();
  return new Promise((resolve) => {
    const done = (ok, text = "", status = 0) => {
      if (recording) samples.push([kind, performance.now() - started, ok]);
      if (recording && !ok) failures[`${kind}: ${status || text}`] = (failures[`${kind}: ${status || text}`] ?? 0) + 1;
      resolve({ ok, text, status });
    };
    const req = http.request(
      {
        host: base.hostname,
        port: base.port,
        path,
        method,
        agent,
        headers: {
          cookie: jar.cookie(),
          "x-forwarded-for": jar.ip,
          ...(method === "GET" ? { "accept-encoding": "gzip" } : {}),
          ...headers,
        },
      },
      (res) => {
        jar.take(res.headers["set-cookie"]);
        const parts = [];
        res.on("data", (d) => parts.push(d));
        res.on("end", () =>
          done(res.statusCode < 400, method === "POST" ? Buffer.concat(parts).toString() : "", res.statusCode),
        );
        res.on("error", (e) => done(false, e.message));
      },
    );
    req.setTimeout(30_000, () => req.destroy(new Error("timeout")));
    req.on("error", (e) => done(false, e.message));
    req.end(body);
  });
}
/** A visitor: own cookies and own made-up network address. */
function visitor() {
  const cookies = new Map();
  const [a, b, c] = randomBytes(3);
  return {
    ip: `10.${a}.${b}.${c}`,
    cookie: () => [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
    take: (list = []) =>
      list.forEach((l) => cookies.set(l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).split(";")[0])),
    set: (k, v) => cookies.set(k, v),
  };
}
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** The time a person looks at a page. When the stage is over, the visit ends here instead. */
let over = new AbortController();
const pause = () =>
  think &&
  new Promise((resolve, reject) => {
    if (over.signal.aborted) return reject(over.signal.reason);
    const timer = setTimeout(resolve, think * (0.5 + Math.random()));
    over.signal.addEventListener("abort", () => (clearTimeout(timer), reject(over.signal.reason)), { once: true });
  });
const page = (jar, kind, path) => send(kind, path, { jar });
async function action(jar, kind, name, args) {
  const { text } = await send(kind, "/checkout", {
    jar,
    method: "POST",
    body: JSON.stringify(args),
    headers: { "next-action": actions[name], "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" },
  });
  const line = text.split("\n").find((l) => l.startsWith("1:"));
  return line ? JSON.parse(line.slice(2)) : null;
}

const tally = { orders: 0, pieces: 0, refused: {} };
const visits = {
  async browse(jar) {
    await page(jar, "home", "/");
    await pause();
    await page(jar, "product list", `/products?page=${1 + Math.floor(Math.random() * 20)}`);
    await pause();
    await page(jar, "filtered list", `/c/${pick(categories)}?sort=price_asc&min=${pick([100, 200, 500])}`);
    await pause();
    await page(jar, "product", `/product/${pick(products).slug}`);
    await page(jar, "search box", `/api/search/suggest?q=${encodeURIComponent(pick(products).word.slice(0, 4))}`);
    await page(jar, "search page", `/search?q=${encodeURIComponent(pick(products).word)}`);
    await pause();
  },
  async landing(jar) {
    await page(jar, "landing page", `/lp/${pick(landing)}`);
    await pause();
  },
  async checkout(jar) {
    const p = pick(products);
    const items = [{ variant_id: p.variant, quantity: 1 + Math.floor(Math.random() * 2) }];
    await page(jar, "product", `/product/${p.slug}`);
    await pause();
    await page(jar, "checkout page", "/checkout");
    await action(jar, "delivery charges", "deliveryFeesAction", [items]);
    const quote = await action(jar, "total", "quoteAction", [items, "Dhaka", "dhanmondi"]);
    await pause();
    const details = {
      name: "Load Test",
      phone: `018${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
      division: "Dhaka",
      district: "Dhaka",
      area: "dhanmondi",
      address: "House 1, Load Road",
      items,
      source: "cart",
    };
    const draftKey = randomUUID();
    await action(jar, "save draft", "saveDraftAction", [{ draftKey, ...details }]);
    const order = {
      checkoutKey: randomUUID(),
      draftKey,
      ...details,
      payment: "cod",
      expectedTotal: quote?.total ?? 0,
    };
    const result = await action(jar, "place order", "placeOrderAction", [order]);
    if (result?.ok) {
      tally.orders++;
      tally.pieces += items[0].quantity;
      // One in ten connections drops and the phone sends the same order again: it must not become a second order.
      if (Math.random() < 0.1) {
        const again = await action(jar, "same order again", "placeOrderAction", [order]);
        if (again?.number !== result.number)
          tally.refused["repeat gave another order"] = (tally.refused["repeat gave another order"] ?? 0) + 1;
      }
    } else {
      const why = result?.error ?? "no answer";
      tally.refused[why] = (tally.refused[why] ?? 0) + 1;
    }
  },
  async admin() {
    const jar = staff;
    await page(jar, "admin orders", `/admin/orders?page=${1 + Math.floor(Math.random() * 30)}`);
    await pause();
    await page(jar, "admin order", `/admin/orders/${pick(numbers)}`);
    await pause();
    await page(jar, "admin dashboard", "/admin");
    await pause();
  },
};
const shares = {
  mixed: [
    ["browse", 0.7],
    ["landing", 0.1],
    ["checkout", 0.15],
    ["admin", 0.05],
  ],
}[mix] ?? [[mix, 1]];
const choose = () => {
  let r = Math.random();
  for (const [name, share] of shares) if ((r -= share) <= 0) return name;
  return shares[0][0];
};

/** One signed-in staff session, made the way the shop does it. */
const staff = visitor();
if (shares.some(([n]) => n === "admin")) {
  const env = Object.fromEntries(
    readFileSync(join(process.env.APP_DIR ?? ".", ".env.local"), "utf8")
      .split("\n")
      .filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
  await db.query(`with u as (insert into auth.users (email) values ('load-owner@pasara.local') on conflict (email) do update set email = excluded.email returning id)
    insert into staff_members (user_id, role_id) select u.id, r.id from u, roles r where r.key = 'super_admin' on conflict (user_id) do nothing`);
  const client = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: { getAll: () => [], setAll: (list) => list.forEach((c) => staff.set(c.name, c.value)) },
  });
  const { error } = await client.auth.signInWithPassword({
    email: "load-owner@pasara.local",
    password: process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password",
  });
  if (error) throw error;
  await new Promise((r) => setTimeout(r, 200));
}

/** Memory and processor time of a program and its children, from /proc (Linux only). */
function usage(match) {
  let mb = 0;
  let ticks = 0;
  try {
    for (const pid of readdirSync("/proc").filter((d) => /^\d+$/.test(d))) {
      const cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\0/g, " ");
      if (!match.test(cmd)) continue;
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
      mb += (Number(stat[21]) * 4096) / 1e6;
      ticks += Number(stat[11]) + Number(stat[12]);
    }
  } catch {
    // A process ended while it was being read.
  }
  return { mb, seconds: ticks / 100 };
}
const watched = {
  app: /^next-server/,
  "database gateway": /postgrest/,
  database: /^postgres: (?!checkpointer|background|walwriter|autovacuum|logical)/,
};

const results = [];
for (const [users, seconds] of stages) {
  samples.length = 0;
  const before = { orders: await count(), reserved: await reserved(), tally: { ...tally } };
  over = new AbortController();
  const crowd = Array.from({ length: users }, async (_, i) => {
    await new Promise((r) =>
      setTimeout(r, (i / users) * Math.min(2000, seconds * 200) + (think ? Math.random() * think : 0)),
    );
    while (!over.signal.aborted)
      await visits[choose()](visitor()).catch((e) => {
        if (e !== over.signal.reason) throw e;
      });
  });
  await new Promise((r) => setTimeout(r, Math.min(3000, seconds * 250))); // everyone has arrived
  recording = true;
  const from = Object.fromEntries(Object.entries(watched).map(([k, m]) => [k, usage(m).seconds]));
  const start = performance.now();
  const peak = { connections: 0 };
  const watch = setInterval(async () => {
    const { rows } = await db.query(
      "select count(*)::int as n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()",
    );
    peak.connections = Math.max(peak.connections, rows[0].n);
    for (const [k, m] of Object.entries(watched)) peak[k] = Math.max(peak[k] ?? 0, usage(m).mb);
  }, 1000);
  await new Promise((r) => setTimeout(r, seconds * 1000));
  recording = false;
  const took = (performance.now() - start) / 1000;
  const cores = Object.fromEntries(
    Object.entries(watched).map(([k, m]) => [k, +((usage(m).seconds - from[k]) / took).toFixed(2)]),
  );
  clearInterval(watch);
  over.abort();
  await Promise.all(crowd);

  const kinds = {};
  for (const [kind, ms, ok] of samples) {
    const k = (kinds[kind] ??= { times: [], failed: 0 });
    k.times.push(ms);
    if (!ok) k.failed++;
  }
  const line = (times, failed) => {
    times.sort((a, b) => a - b);
    const at = (q) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * q))]);
    return {
      requests: times.length,
      average: Math.round(times.reduce((a, b) => a + b, 0) / times.length),
      p50: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      max: at(1),
      failed,
    };
  };
  const table = Object.fromEntries(
    Object.entries(kinds)
      .sort()
      .map(([k, v]) => [k, line(v.times, v.failed)]),
  );
  const all = line(
    samples.map((s) => s[1]),
    samples.filter((s) => !s[2]).length,
  );
  const orders = (await count()) - before.orders;
  const answered = tally.orders - before.tally.orders;
  const pieces = (await reserved()) - before.reserved;
  results.push({
    users,
    seconds: Math.round(took),
    requestsPerSecond: +(all.requests / took).toFixed(1),
    errorPercent: +((all.failed / all.requests) * 100).toFixed(2),
    all,
    pages: table,
    orders: {
      answeredOk: answered,
      inDatabase: orders,
      piecesReservedMatch: pieces === tally.pieces - before.tally.pieces,
    },
    peak: Object.fromEntries(
      Object.entries(peak).map(([k, v]) => [k === "connections" ? k : `${k} MB`, Math.round(v)]),
    ),
    cores,
  });
  console.log(
    `\n${users} shoppers, ${Math.round(took)} s: ${results.at(-1).requestsPerSecond} requests/s, ${results.at(-1).errorPercent}% errors`,
  );
  console.table({ ...table, ALL: all });
  console.log("orders", results.at(-1).orders, "peak", results.at(-1).peak, "cores used", cores);
}
if (Object.keys(tally.refused).length) console.log("refused orders:", tally.refused);
if (Object.keys(failures).length) console.log("failed requests:", failures);
if (arg("out"))
  writeFileSync(
    arg("out"),
    JSON.stringify({ mix, think: think / 1000, results, refused: tally.refused, failures }, null, 1),
  );
await db.end();
agent.destroy();
process.exit(0);
