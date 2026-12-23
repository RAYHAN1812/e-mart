// Two checks before a change is merged, also run on GitHub:  pnpm check:repo
// 1. No key, password or private file is in the repository.
// 2. Database updates only ever add: files already on main stay as they are, new ones come after them, and nothing
//    deletes data unless the file says the owner approved it.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { destructive, findSecrets, migrationProblems, privateFile } from "./rules.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64e6 });
const problems = [];

const files = git("ls-files", "-z").split("\0").filter(Boolean);
for (const file of files) {
  if (privateFile(file)) problems.push(`${file}: this kind of file must never be in the repository`);
  if (/\.(png|jpe?g|webp|avif|ico|woff2?|pdf)$/i.test(file)) continue;
  for (const { line, what } of findSecrets(readFileSync(file, "utf8")))
    problems.push(`${file}:${line}: looks like ${what}`);
}

const base = process.env.CHECK_BASE ?? "origin/main";
const dir = "supabase/migrations";
let old = null;
try {
  old = Object.fromEntries(
    git("ls-tree", "-r", base, "--", dir)
      .split("\n")
      .filter(Boolean)
      .map((l) => [l.split("\t")[1], l.split(/\s+/)[2]]),
  );
} catch {
  problems.push(`Can't read ${base}. Run: git fetch origin main`);
}
if (old) {
  const now = Object.fromEntries(
    files.filter((f) => f.startsWith(`${dir}/`)).map((f) => [f, git("hash-object", f).trim()]),
  );
  problems.push(...migrationProblems(old, now));
  for (const file of Object.keys(now).filter((f) => !(f in old))) {
    const sql = readFileSync(file, "utf8");
    const found = destructive(sql);
    if (found.length && !/^-- destructive: approved by the owner on \d{4}-\d{2}-\d{2}/m.test(sql))
      problems.push(`${file}: deletes data or structure (${found.join("; ")}) without the owner's approval line`);
  }
}

if (problems.length) {
  console.error(`${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`${files.length} files and ${Object.keys(old).length} applied database updates checked: nothing wrong.`);
