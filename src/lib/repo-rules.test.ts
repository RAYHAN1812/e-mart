import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { destructive, findSecrets, migrationProblems, privateFile } from "../../scripts/check/rules.mjs";

/** The checks that run before a merge must catch what they are for. All values here are made up. */
describe("secrets", () => {
  const jwt = (role: string) =>
    `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.${"x".repeat(43)}`;
  it.each([
    ["sb_" + "secret_abcdefgh12345678XYZ", "a Supabase secret key"],
    ["-----BEGIN " + "PRIVATE KEY-----", "a private key"],
    [`key: "${jwt("service_role")}"`, "a Supabase service key"],
    ["STEADFAST_API" + "_KEY=ab12cd34ef56gh78ij90", "a value for STEADFAST_API_KEY"],
    ["postgresql://postgres.abc:" + "hunter2hunter2@db.example.co/postgres", "a database password"],
  ])("finds %s", (text, what) => expect(findSecrets(`first\n${text}`)).toEqual([{ line: 2, what }]));

  it.each([
    `NEXT_PUBLIC_KEY=${jwt("anon")}`,
    "const k = process.env.STEADFAST_API_KEY;",
    "STEADFAST_API_KEY=",
    "postgresql://postgres@localhost:54322/x",
    "postgresql://postgres.ref:[YOUR-PASSWORD]@host/postgres",
  ])("leaves %s alone", (text) => expect(findSecrets(text)).toEqual([]));

  it("refuses private files", () => {
    expect([".env.local", "a/.env", "x.pem", "sadid-mart-backups/a.json"].every(privateFile)).toBe(true);
    expect([".env.example", "src/lib/env.ts"].some(privateFile)).toBe(false);
  });
});

describe("database updates", () => {
  const f = (n: string) => `supabase/migrations/${n}`;
  const old = { [f("20260101000100_a.sql")]: "1", [f("20260102000100_b.sql")]: "2" };
  it("allows new files after the last one", () =>
    expect(migrationProblems(old, { ...old, [f("20260103000100_c.sql")]: "3" })).toEqual([]));
  it("refuses a changed, removed, badly named or out-of-order file", () => {
    expect(migrationProblems(old, { ...old, [f("20260101000100_a.sql")]: "x" })[0]).toMatch(/was changed/);
    expect(migrationProblems(old, { [f("20260101000100_a.sql")]: "1" })[0]).toMatch(/was removed/);
    expect(migrationProblems(old, { ...old, [f("20260101000200_c.sql")]: "3" })[0]).toMatch(/must sort after/);
    expect(migrationProblems(old, { ...old, [f("fix.sql")]: "3" })[0]).toMatch(/name it like/);
  });
  it("sees statements that lose data, but not function bodies or comments", () => {
    expect(destructive("alter table a drop column b; TRUNCATE x; delete from y where 1=1;")).toHaveLength(3);
    expect(
      destructive(
        "-- drop table a\ncreate function f() returns void as $$ begin delete from a; end $$ language plpgsql;",
      ),
    ).toEqual([]);
    expect(destructive("revoke truncate, trigger on all tables in schema public from anon;")).toEqual([]);
  });
});

/** The code is shared by every store: a store's own name, domain or details belong in its database, never in `src`. */
describe("no store-specific names in the shared code", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  it("src has no Sadid Mart name, domain or contact detail outside tests", () => {
    const files = walk("src").filter((f) => /\.(ts|tsx|css|json)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f));
    const found = files.filter((f) => /sadid|8801346792773|Konapara/i.test(readFileSync(f, "utf8")));
    expect(found).toEqual([]);
  });
});
