// Pure rules for setting up a new store, used by init.mjs and tested in src/lib/release-rules.test.ts.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks the answers given for a new store and returns the brand values to write, or the problems. */
export function newStoreBrand({ name, prefix, ownerEmail }) {
  const problems = [];
  const n = (name ?? "").trim();
  const p = (prefix ?? "").trim().toUpperCase();
  const e = (ownerEmail ?? "").trim().toLowerCase();
  if (n.length < 2 || n.length > 60) problems.push("--name must be 2 to 60 characters");
  if (!/^[A-Z]{2,4}$/.test(p)) problems.push("--prefix must be 2 to 4 capital letters");
  if (!EMAIL.test(e)) problems.push("--owner-email must be an email address");
  return problems.length
    ? { problems }
    : { problems, brand: { name: n, legalName: n, orderNumberPrefix: p }, ownerEmail: e };
}

/** A store may only be initialised while it is still empty of business data. */
export function emptyStoreProblems(counts) {
  return Object.entries(counts)
    .filter(([, n]) => Number(n) > 0)
    .map(([what, n]) => `${what}: ${n} found. This store is already in use, so nothing was changed.`);
}
