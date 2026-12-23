import { describe, expect, it } from "vitest";
import { baselineFiles, fingerprint, hostOf, hostProblem, plan, TRACKING_FILE } from "../../scripts/release/rules.mjs";
import { emptyStoreProblems, newStoreBrand } from "../../scripts/new-store/rules.mjs";

const f = (name: string, sha = name.slice(0, 4).padEnd(64, "0")) => ({ name, sha256: sha });
const A = f("20261209000100_foundation.sql");
const B = f("20261209000200_catalog_inventory.sql");
const C = f("20261230000100_schema_migrations.sql");

describe("migration fingerprints", () => {
  it("are the same whatever the line endings, so SQL pasted from Windows matches", () => {
    expect(fingerprint("select 1;\r\nselect 2;\r\n")).toBe(fingerprint("select 1;\nselect 2;\n"));
    expect(fingerprint("select 1;")).toMatch(/^[0-9a-f]{64}$/);
  });
  it("change when the SQL changes", () => {
    expect(fingerprint("select 1;")).not.toBe(fingerprint("select 2;"));
  });
});

describe("update plan", () => {
  it("lists what a store is missing, in order", () => {
    const p = plan([C, A, B], [A]);
    expect(p.problems).toEqual([]);
    expect(p.pending.map((x: { name: string }) => x.name)).toEqual([B.name, C.name]);
    expect(p.applied.map((x: { name: string }) => x.name)).toEqual([A.name]);
  });
  it("has nothing to do when the store is up to date", () => {
    expect(plan([A, B], [A, B]).pending).toEqual([]);
  });
  it("refuses when a file was edited after it was applied", () => {
    const p = plan([{ ...A, sha256: "f".repeat(64) }, B], [A]);
    expect(p.problems.join()).toMatch(/edited after it was applied/);
  });
  it("refuses when an applied file has gone from the repository", () => {
    expect(plan([B], [A, B]).problems.join()).toMatch(/gone from the repository/);
  });
  it("refuses duplicates in the files and in the record", () => {
    expect(plan([A, A], []).problems.join()).toMatch(/share this name/);
    expect(plan([A], [A, A]).problems.join()).toMatch(/recorded twice/);
  });
  it("refuses a new file that sorts before one already applied", () => {
    expect(plan([A, B, C], [A, C]).problems.join()).toMatch(/out of order/);
  });
  it("refuses badly named files", () => {
    expect(plan([f("fix.sql")], []).problems.join()).toMatch(/name it like/);
  });
  it("picks the files up to a baseline", () => {
    expect(baselineFiles([C, A, B], B.name).map((x: { name: string }) => x.name)).toEqual([A.name, B.name]);
    expect(() => baselineFiles([A], "20990101000100_nope.sql")).toThrow();
  });
});

describe("new store set-up", () => {
  it("accepts a clean answer and tidies it", () => {
    const r = newStoreBrand({ name: " My Shop ", prefix: "ms", ownerEmail: "Owner@Example.com " });
    expect(r.problems).toEqual([]);
    expect(r.brand).toEqual({ name: "My Shop", legalName: "My Shop", orderNumberPrefix: "MS" });
    expect(r.ownerEmail).toBe("owner@example.com");
  });
  it("lists every wrong answer", () => {
    const r = newStoreBrand({ name: "", prefix: "1", ownerEmail: "nope" });
    expect(r.problems).toHaveLength(3);
  });
  it("refuses a store that is already in use", () => {
    expect(emptyStoreProblems({ orders: 0, staff: 0 })).toEqual([]);
    expect(emptyStoreProblems({ orders: 3, staff: 0 })[0]).toMatch(/already in use/);
  });
});

describe("store host check and baseline limits", () => {
  const url = "postgresql://postgres:secret@db.newstoreref.supabase.co:5432/postgres";
  it("needs the host to be named, and to match, without printing the password", () => {
    expect(hostOf(url)).toBe("db.newstoreref.supabase.co");
    expect(hostProblem(url, undefined)).toContain("--expect-host");
    expect(hostProblem(url, "oldstoreref")).toContain("does not contain");
    expect(hostProblem(url, "newstoreref")).toBeNull();
    expect(hostProblem("not a url", "x")).toContain("not a database address");
    for (const msg of [hostProblem(url, "oldstoreref"), hostProblem(url, undefined)])
      expect(msg).not.toContain("secret");
  });
  it("a baseline can never include the tracking file or anything after it", () => {
    const f = [{ name: "20261229000100_a.sql" }, { name: TRACKING_FILE }];
    expect(() => baselineFiles(f, TRACKING_FILE)).toThrow(/must end before/);
    expect(baselineFiles(f, "20261229000100_a.sql")).toHaveLength(1);
  });
});
