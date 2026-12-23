import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * A function marked "use cache" keeps its answer for the next visitors. If it swallows a database error, a hiccup of one
 * second is shown as "not found" or "no products" for minutes. So each such read must throw, or look at the error.
 */
const files = execSync(`grep -rl '"use cache"' src --include=*.ts --include=*.tsx`, { encoding: "utf8" })
  .trim()
  .split("\n")
  .filter((f) => !f.includes(".test."));

describe("saved database reads", () => {
  it.each(files)("%s never saves a failed answer", (file) => {
    const functions = readFileSync(file, "utf8")
      .split(/^(?=(?:export )?(?:default )?(?:async )?function |export default async function )/m)
      .filter((part) => part.includes('"use cache"') || part.includes("async function loadStoredBrand"));
    for (const body of functions) {
      const reads = body.match(/\.(?:from|rpc)\(\s*"/g)?.length ?? 0;
      const checked = body.match(/\.throwOnError\(\)|throw new Error/g)?.length ?? 0;
      expect(checked, body.slice(0, 80)).toBeGreaterThanOrEqual(reads);
    }
  });
});
