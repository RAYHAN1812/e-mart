// Development-only stand-in for the Supabase REST API: PostgREST behind a /rest/v1 gateway.
// Usage: node scripts/local-stack.mjs   (needs Postgres on 54322 and POSTGREST_BIN pointing at a PostgREST binary)
// Prints NEXT_PUBLIC_SUPABASE_URL, a publishable (anon) key and a secret (service role) key for .env.local.
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import http from "node:http";

const secret = process.env.LOCAL_JWT_SECRET ?? "local-dev-only-jwt-secret-change-me-0123456789";
const db = process.env.LOCAL_REST_DB ?? "postgresql://authenticator@localhost:54322/pasara_dev";
const restPort = 54331;
const gatewayPort = Number(process.env.LOCAL_GATEWAY_PORT ?? 54321);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (payload) => {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64({ iss: "local", iat: 1700000000, exp: 2000000000, ...payload });
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
};

const rest = spawn(process.env.POSTGREST_BIN ?? "postgrest", [], {
  env: {
    ...process.env,
    PGRST_DB_URI: db,
    PGRST_DB_SCHEMAS: "public",
    PGRST_DB_ANON_ROLE: "anon",
    PGRST_JWT_SECRET: secret,
    PGRST_SERVER_PORT: String(restPort),
    PGRST_DB_EXTRA_SEARCH_PATH: "public,extensions",
  },
  stdio: "inherit",
});

http
  .createServer((req, res) => {
    if (!req.url.startsWith("/rest/v1")) {
      res.writeHead(404).end(JSON.stringify({ message: "Only /rest/v1 is available in the local stack" }));
      return;
    }
    const headers = { ...req.headers };
    // Supabase clients send the key as apikey; PostgREST reads the Authorization header.
    if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
    const up = http.request(
      { host: "127.0.0.1", port: restPort, path: req.url.slice("/rest/v1".length) || "/", method: req.method, headers },
      (r) => {
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      },
    );
    up.on("error", () => res.writeHead(502).end());
    req.pipe(up);
  })
  .listen(gatewayPort, () => {
    console.log(`NEXT_PUBLIC_SUPABASE_URL=http://localhost:${gatewayPort}`);
    console.log(`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${sign({ role: "anon" })}`);
    console.log(`SUPABASE_SECRET_KEY=${sign({ role: "service_role" })}`);
  });

process.on("SIGTERM", () => rest.kill());
process.on("SIGINT", () => rest.kill());
