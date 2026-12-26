import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { addressProblem, BLOCKED_REFS, hostProblem, storeOf } from "../../scripts/release/rules.mjs";

const REF = "abcdefghijklmnopqrst";
const pooler = (ref: string) =>
  `postgresql://postgres.${ref}:secret@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres`;
const direct = (ref: string) => `postgresql://postgres:secret@db.${ref}.supabase.co:5432/postgres`;

describe("which store an address opens", () => {
  it("reads the reference from a direct and from a shared address", () => {
    expect(storeOf(direct(REF))).toBe(REF);
    expect(storeOf(pooler(REF))).toBe(REF);
    expect(storeOf("postgresql://postgres@localhost:54322/x")).toBe("localhost");
  });
  it("accepts only the exact reference, not a part of it or of the shared host", () => {
    for (const url of [direct(REF), pooler(REF)]) {
      expect(hostProblem(url, REF)).toBeNull();
      for (const wrong of ["zzzzzzzzzzzzzzzzzzzz", REF.slice(0, 5), "pooler", "supabase", "ap-southeast-1", " "])
        expect(hostProblem(url, wrong)).toContain("does not contain");
      expect(hostProblem(url, undefined)).toContain("--expect-host");
    }
  });
  it("refuses a shared address without a reference, and settings that redirect the connection", () => {
    expect(addressProblem("postgresql://postgres:secret@aws-1-x.pooler.supabase.com:5432/postgres")).toContain(
      "project reference",
    );
    for (const q of ["host=db.other.supabase.co", "user=postgres.other", "options=reference%3Dother"])
      expect(addressProblem(`${pooler(REF)}?${q}`)).toContain("another store");
    expect(addressProblem(`${pooler(REF)}?uselibpqcompat=true&sslmode=require`)).toBeNull();
  });
});

describe("blocked projects", () => {
  it("names Sadid Mart and its old copy", () => {
    expect(BLOCKED_REFS).toEqual(["lufnectcaubkkibgsfie", "okujkcszwhtwuuxvonat"]);
  });
  it.each(BLOCKED_REFS)("%s is refused even when it is the one asked for, without showing the password", (ref) => {
    const encoded = pooler(ref).replace(`postgres.${ref}`, `postgres%2E${ref.replace("u", "%75").toUpperCase()}`);
    for (const url of [direct(ref), pooler(ref), direct(ref.toUpperCase()), encoded]) {
      expect(hostProblem(url, ref)).toContain("blocked project");
      expect(hostProblem(url, ref)).not.toContain("secret");
    }
  });
  it.each(["scripts/release/apply-migrations.mjs", "scripts/new-store/init.mjs"])(
    "%s stops before connecting, in a dry run and with --apply",
    (script) => {
      const args = ["--name", "X Shop", "--prefix", "XS", "--owner-email", "a@example.com"];
      for (const ref of BLOCKED_REFS)
        for (const extra of [[], ["--apply", "--i-have-approval", "--expect-host", ref]]) {
          const r = spawnSync("node", [script, ...args, ...extra], {
            env: { ...process.env, DATABASE_URL: pooler(ref) },
            encoding: "utf8",
          });
          expect(r.status).toBe(2);
          expect(r.stderr).toContain("blocked project");
          expect(r.stdout + r.stderr).not.toContain("secret");
        }
    },
  );
});
