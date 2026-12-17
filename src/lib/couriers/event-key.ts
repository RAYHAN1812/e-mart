import { createHash } from "node:crypto";

/** JSON with object keys in sorted order, so the same payload always gives the same text. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Identity of one courier update: a retry of the same delivery gives the same key. */
export function courierEventKey(status: string, raw: unknown): string {
  return createHash("sha256")
    .update(`${status}\n${canonical(raw ?? {})}`)
    .digest("hex");
}
