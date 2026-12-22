// Development-only stand-in for Supabase: PostgREST behind /rest/v1 and a minimal /auth/v1.
// Never deploy this. Every account shares LOCAL_DEV_PASSWORD.
// Usage: node scripts/local-stack.mjs   (needs Postgres on 54322 and POSTGREST_BIN pointing at a PostgREST binary)
// Prints NEXT_PUBLIC_SUPABASE_URL, a publishable (anon) key and a secret (service role) key for .env.local.
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import http from "node:http";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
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

// Minimal stand-in for Supabase Storage, so photo uploads work on this computer.
// Files go to .local-storage/<bucket>/<path>. Uploads need a signed-in staff member with the
// same permission the real storage policies ask for; reads are public, like the real public buckets.
const storageRoot = resolve(process.env.LOCAL_STORAGE_DIR ?? ".local-storage");
const bucketPermission = { "product-media": "products.write", "site-media": "content.write" };
const imageTypes = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };
const safePath = (p) => /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\.(jpg|jpeg|png|webp|avif)$/.test(p) && !p.includes("..");

/** The server's own key may use every bucket; a signed-in person needs the permission the real storage rules ask for. */
async function mayUseBucket(claims, permission) {
  if (claims?.role === "service_role") return true;
  if (!claims?.sub) return false;
  const c = await adminDb.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    return (await c.query("select public.has_permission($1) as ok", [permission])).rows[0]?.ok === true;
  } finally {
    await c.query("rollback");
    c.release();
  }
}

async function storage(req, res) {
  const url = new URL(req.url, "http://local");
  const pub = url.pathname.match(/^\/storage\/v1\/object\/public\/([a-z-]+)\/(.+)$/);
  if (pub && (req.method === "GET" || req.method === "HEAD")) {
    const [, bucket, path] = pub;
    if (!bucketPermission[bucket] || !safePath(path)) return send(res, 404, { message: "Not found" });
    try {
      const data = await readFile(join(storageRoot, bucket, path));
      res.writeHead(200, {
        "content-type": imageTypes[path.split(".").pop()],
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      });
      return res.end(req.method === "HEAD" ? undefined : data);
    } catch {
      return send(res, 404, { message: "Not found" });
    }
  }
  const claims = verify(String(req.headers.authorization ?? "").replace(/^Bearer /i, ""));
  const listing = url.pathname.match(/^\/storage\/v1\/object\/list\/([a-z-]+)$/);
  const file = url.pathname.match(/^\/storage\/v1\/object\/([a-z-]+)\/(.+)$/);
  const bucket = (listing ?? file)?.[1];
  if (url.pathname === "/storage/v1/bucket" && req.method === "GET") {
    if (claims?.role !== "service_role") return send(res, 403, { message: "Not allowed" });
    return send(
      res,
      200,
      Object.keys(bucketPermission).map((id) => ({ id, name: id, public: true })),
    );
  }
  if (!bucket || !bucketPermission[bucket]) return send(res, 404, { message: "Not available in the local stack" });
  if (!(await mayUseBucket(claims, bucketPermission[bucket]))) return send(res, 403, { message: "Not allowed" });
  if (listing && req.method === "POST") {
    const { prefix = "", limit = 100, offset = 0 } = await readJson(req);
    const folder = join(storageRoot, bucket, prefix);
    if (!folder.startsWith(join(storageRoot, bucket))) return send(res, 400, { message: "Bad path" });
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    const page = entries.sort((a, b) => (a.name < b.name ? -1 : 1)).slice(offset, offset + limit);
    return send(
      res,
      200,
      await Promise.all(
        page.map(async (e) => {
          if (e.isDirectory()) return { name: e.name, id: null, updated_at: null, metadata: null };
          const { size, mtime } = await stat(join(folder, e.name));
          const metadata = { size, mimetype: imageTypes[e.name.split(".").pop()], cacheControl: "max-age=31536000" };
          return { name: e.name, id: `${bucket}/${prefix}/${e.name}`, updated_at: mtime.toISOString(), metadata };
        }),
      ),
    );
  }
  const path = file?.[2] ?? "";
  if (!safePath(path)) return send(res, 400, { message: "Unsupported file name" });
  if (req.method === "GET") {
    const data = await readFile(join(storageRoot, bucket, path)).catch(() => null);
    if (!data) return send(res, 404, { message: "Not found" });
    res.writeHead(200, { "content-type": imageTypes[path.split(".").pop()] });
    return res.end(data);
  }
  if (req.method !== "POST" && req.method !== "PUT") return send(res, 405, { message: "Not available" });
  const request = new Request(url, { method: req.method, headers: req.headers, body: req, duplex: "half" });
  let bytes;
  if (String(req.headers["content-type"] ?? "").startsWith("multipart/form-data")) {
    const form = await request.formData();
    const file = [...form.values()].find((v) => typeof v === "object" && "arrayBuffer" in v);
    bytes = file ? Buffer.from(await file.arrayBuffer()) : null;
  } else {
    bytes = Buffer.from(await request.arrayBuffer());
  }
  if (!bytes?.length || bytes.length > 5 * 1024 * 1024)
    return send(res, 400, { message: "Images must be 5 MB or smaller" });
  const target = join(storageRoot, bucket, path);
  if (!target.startsWith(storageRoot)) return send(res, 400, { message: "Bad path" });
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return send(res, 200, { Key: `${bucket}/${path}`, Id: path });
}

http
  .createServer((req, res) => {
    if (req.url.startsWith("/storage/v1")) {
      storage(req, res).catch((e) => send(res, 500, { message: String(e) }));
      return;
    }
    if (req.url.startsWith("/auth/v1")) {
      auth(req, res).catch((e) => send(res, 500, { msg: String(e) }));
      return;
    }
    if (!req.url.startsWith("/rest/v1")) {
      res
        .writeHead(404)
        .end(JSON.stringify({ message: "Only /rest/v1, /auth/v1 and /storage/v1 are available in the local stack" }));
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
