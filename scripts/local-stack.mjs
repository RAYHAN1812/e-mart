// Development-only stand-in for Supabase: PostgREST behind /rest/v1 and a minimal /auth/v1.
// Never deploy this. Every account shares LOCAL_DEV_PASSWORD.
// Usage: node scripts/local-stack.mjs   (needs Postgres on 54322 and POSTGREST_BIN pointing at a PostgREST binary)
// Prints NEXT_PUBLIC_SUPABASE_URL, a publishable (anon) key and a secret (service role) key for .env.local.
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import http from "node:http";
import pg from "pg";

const secret = process.env.LOCAL_JWT_SECRET ?? "local-dev-only-jwt-secret-change-me-0123456789";
const db = process.env.LOCAL_REST_DB ?? "postgresql://authenticator@localhost:54322/pasara_dev";
const restPort = 54331;
const gatewayPort = Number(process.env.LOCAL_GATEWAY_PORT ?? 54321);

// Every local account signs in with this password. Development only; real auth is Supabase Auth.
const devPassword = process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password";
const adminDb = new pg.Pool({
  connectionString: process.env.LOCAL_AUTH_DB ?? db.replace("authenticator@", "postgres@"),
  max: 2,
});

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (payload) => {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64({ iss: "local", iat: 1700000000, exp: 2000000000, ...payload });
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
};

// LOCAL_REST_EXTERNAL=1 means PostgREST already runs on restPort (the Docker setup); otherwise start the binary.
const rest =
  process.env.LOCAL_REST_EXTERNAL === "1"
    ? null
    : spawn(process.env.POSTGREST_BIN ?? "postgrest", [], {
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

const verify = (token) => {
  const [h, b, sig] = String(token ?? "").split(".");
  if (!sig || createHmac("sha256", secret).update(`${h}.${b}`).digest("base64url") !== sig) return null;
  const claims = JSON.parse(Buffer.from(b, "base64url").toString());
  return claims.exp * 1000 > Date.now() ? claims : null;
};
const readJson = (req) =>
  new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw || "{}"));
      } catch {
        resolve({});
      }
    });
  });
const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body === undefined ? "" : JSON.stringify(body));
};
const toUser = (u) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  email: u.email,
  phone: u.phone ?? "",
  app_metadata: { provider: "email" },
  user_metadata: u.raw_user_meta_data ?? {},
  created_at: u.created_at,
  email_confirmed_at: u.created_at,
});
const session = (u) => {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: sign({
      sub: u.id,
      role: "authenticated",
      aud: "authenticated",
      email: u.email,
      iat: now,
      exp: now + 3600,
    }),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: Buffer.from(`${u.id}:${createHmac("sha256", secret).update(u.id).digest("hex")}`).toString(
      "base64url",
    ),
    user: toUser(u),
  };
};

/** Minimal stand-in for Supabase Auth: password and refresh-token sign-in, sign-up, current user, sign-out. */
async function auth(req, res) {
  const url = new URL(req.url, "http://local");
  const path = url.pathname.slice("/auth/v1".length);
  const one = async (sql, args) => (await adminDb.query(sql, args)).rows[0];
  if (path === "/token" && req.method === "POST") {
    const body = await readJson(req);
    let user;
    if (url.searchParams.get("grant_type") === "password") {
      if (body.password !== devPassword)
        return send(res, 400, {
          code: "invalid_credentials",
          error_code: "invalid_credentials",
          msg: "Invalid login credentials",
        });
      user = await one("select * from auth.users where lower(email) = lower($1)", [body.email ?? ""]);
    } else if (url.searchParams.get("grant_type") === "refresh_token") {
      const [id, mac] = Buffer.from(String(body.refresh_token ?? ""), "base64url")
        .toString()
        .split(":");
      if (id && mac === createHmac("sha256", secret).update(id).digest("hex"))
        user = await one("select * from auth.users where id = $1", [id]);
    }
    if (!user)
      return send(res, 400, {
        code: "invalid_credentials",
        error_code: "invalid_credentials",
        msg: "Invalid login credentials",
      });
    return send(res, 200, session(user));
  }
  if (path === "/signup" && req.method === "POST") {
    const body = await readJson(req);
    if (body.password !== devPassword)
      return send(res, 422, {
        code: "weak_password",
        error_code: "weak_password",
        msg: `Local accounts use the password ${devPassword}`,
      });
    const user = await one(
      "insert into auth.users (email, raw_user_meta_data) values ($1, $2) on conflict (email) do update set email = excluded.email returning *",
      [body.email, body.data ?? {}],
    );
    return send(res, 200, session(user));
  }
  const claims = verify((req.headers.authorization ?? "").replace(/^Bearer /i, ""));
  if (path === "/user" && req.method === "GET") {
    const user = claims?.sub && (await one("select * from auth.users where id = $1", [claims.sub]));
    return user
      ? send(res, 200, toUser(user))
      : send(res, 401, { code: "bad_jwt", error_code: "bad_jwt", msg: "invalid JWT" });
  }
  if (path === "/logout") return send(res, 204);
  if (path === "/.well-known/jwks.json") return send(res, 200, { keys: [] });
  return send(res, 404, { msg: `Not available in the local stack: ${path}` });
}

http
  .createServer((req, res) => {
    if (req.url.startsWith("/auth/v1")) {
      auth(req, res).catch((e) => send(res, 500, { msg: String(e) }));
      return;
    }
    if (!req.url.startsWith("/rest/v1")) {
      res
        .writeHead(404)
        .end(JSON.stringify({ message: "Only /rest/v1 and /auth/v1 are available in the local stack" }));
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

console.log(`Local accounts sign in with password: ${devPassword}`);
process.on("SIGTERM", () => (rest?.kill(), process.exit(0)));
process.on("SIGINT", () => (rest?.kill(), process.exit(0)));
