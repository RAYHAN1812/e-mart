// One command to run Pasara on your own computer with sample data.
// Usage: pnpm local        start the database (Docker), the local sign-in gateway and the website
//        pnpm local:reset  wipe local data and rebuild it from the sample data
//        pnpm local:stop   stop the Docker database
// Development only. Every local account signs in with the password local-dev-password.
import { createHmac } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const cmd = process.argv[2] ?? "start";

const run = (bin, args, opts = {}) => spawnSync(bin, args, { cwd: root, stdio: "inherit", shell: win, ...opts });
const fail = (msg) => {
  console.error(`\n${msg}\n`);
  process.exit(1);
};

if (run("docker", ["info"], { stdio: "ignore" }).status !== 0)
  fail(
    "Docker is not running. Install Docker Desktop (https://www.docker.com/products/docker-desktop/), open it, then try again.",
  );

if (cmd === "stop") process.exit(run("docker", ["compose", "stop"]).status ?? 0);

if (cmd === "reset") {
  console.log("Rebuilding the local database from the sample data...");
  if (run("docker", ["compose", "up", "-d", "db"]).status !== 0) fail("Could not start the database container.");
  if (run("docker", ["compose", "run", "--rm", "-e", "RESET=1", "seed"]).status !== 0)
    fail("Rebuilding the database failed. See the messages above.");
  run("docker", ["compose", "restart", "rest"]);
  console.log("Done. Run `pnpm local` to start the site.");
  process.exit(0);
}

console.log("Starting the local database (the first run downloads about 150 MB)...");
if (run("docker", ["compose", "up", "-d"]).status !== 0)
  fail("Docker could not start the database. If port 54322 or 54331 is in use, stop whatever uses it and try again.");

// Wait for PostgREST to answer.
const deadline = Date.now() + 120_000;
for (;;) {
  try {
    const r = await fetch("http://localhost:54331/");
    if (r.ok) break;
  } catch {}
  if (Date.now() > deadline)
    fail("The database did not become ready in 2 minutes. Run `docker compose logs` to see why.");
  await new Promise((r) => setTimeout(r, 1000));
}

// Write the local keys into .env.local, keeping anything else already there.
const secret = "local-dev-only-jwt-secret-change-me-0123456789";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (payload) => {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64({ iss: "local", iat: 1700000000, exp: 2000000000, ...payload });
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
};
const wanted = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: sign({ role: "anon" }),
  SUPABASE_SECRET_KEY: sign({ role: "service_role" }),
};
const envPath = join(root, ".env.local");
const lines = existsSync(envPath) ? readFileSync(envPath, "utf8").split(/\r?\n/) : [];
const kept = lines.filter((l) => l.trim() && !Object.keys(wanted).some((k) => l.startsWith(`${k}=`)));
writeFileSync(envPath, [...Object.entries(wanted).map(([k, v]) => `${k}=${v}`), ...kept, ""].join("\n"));

const children = [
  spawn(process.execPath, ["scripts/local-stack.mjs"], {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, LOCAL_REST_EXTERNAL: "1" },
  }),
  spawn("pnpm", ["exec", "next", "dev"], { cwd: root, stdio: "inherit", shell: win }),
];
const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const c of children) c.on("exit", (code) => code && code !== 0 && stop());

setTimeout(() => {
  console.log(`
  Pasara is running on your computer.
    Shop:   http://localhost:3000
    Admin:  http://localhost:3000/admin   (owner@pasara.local / local-dev-password)
  Press Ctrl+C to stop. Your local data is kept until you run pnpm local:reset.
`);
}, 4000);
