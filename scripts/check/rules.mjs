const SECRETS = [
  [/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/, "a private key"],
  [/\bsb_secret_[A-Za-z0-9_-]{16,}/, "a Supabase secret key"],
  [/\bsbp_[a-f0-9]{40}\b/, "a Supabase account token"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{40,}/, "a GitHub token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "an AWS key"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, "a Google key"],
  [/\bEAA[A-Za-z0-9]{60,}/, "a Facebook token"],
  [/\bsk-[A-Za-z0-9_-]{24,}/, "an AI service key"],
  [
    /postgres(?:ql)?:\/\/[^\s:@/]+:(?![^\s@]*(?:password|\$\{|\[|<|\.\.\.))[^\s@]{8,}@(?!localhost|127\.)/i,
    "a database password",
  ],
];
/** A signed Supabase key that opens everything (role service_role). The public "anon" one is meant to be seen. */
const serviceJwt = (line) =>
  (line.match(/\beyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]{20,}/g) ?? []).some((t) =>
    Buffer.from(t.split(".")[1], "base64url").toString().includes('"service_role"'),
  );
/** NAME=value for a server-only setting, with a real-looking value. */
const ASSIGNED =
  /\b((?:STEADFAST|PATHAO|FRAUDCHECKER|SUPABASE|META|SSLCOMMERZ|BKASH|NAGAD|RESEND|BACKUP)_\w*(?:KEY|SECRET|TOKEN|PASSWORD|PASSPHRASE|CLIENT_ID))\s*[=:]\s*["']?([A-Za-z0-9+/_.-]{16,})/;

export function findSecrets(text) {
  return text.split("\n").flatMap((line, i) => {
    const hit = SECRETS.find(([re]) => re.test(line))?.[1];
    if (hit) return [{ line: i + 1, what: hit }];
    if (serviceJwt(line)) return [{ line: i + 1, what: "a Supabase service key" }];
    const set = line.match(ASSIGNED);
    // Real keys mix letters and digits; names of variables, functions and examples don't.
    if (set && /\d/.test(set[2]) && /[a-z]/i.test(set[2]) && !/process\.env|example|your|test/i.test(set[2]))
      return [{ line: i + 1, what: `a value for ${set[1]}` }];
    return [];
  });
}

/** Files that hold secrets or customer data by their nature. */
export const privateFile = (path) =>
  (/(^|\/)\.env(\.|$)/.test(path) && !/\.env\.example$/.test(path)) ||
  /\.(pem|key|p12|pfx|dump|locked)$/i.test(path) ||
  /(^|\/)(sadid-mart-backups|\.local-storage)\//.test(path);

/** `old` and `now` map each migration file to the fingerprint of its content. */
export function migrationProblems(old, now) {
  const last = Object.keys(old).sort().at(-1) ?? "";
  return [
    ...Object.keys(old).flatMap((f) =>
      !(f in now)
        ? [`${f}: was removed, but it may already be in the live database`]
        : now[f] !== old[f]
          ? [`${f}: was changed, but it may already be in the live database. Add a new file instead`]
          : [],
    ),
    ...Object.keys(now)
      .filter((f) => !(f in old))
      .flatMap((f) => [
        ...(/\/\d{14}_[a-z0-9_]+\.sql$/.test(f) ? [] : [`${f}: name it like 20261231000100_what_it_does.sql`]),
        ...(f > last ? [] : [`${f}: must sort after ${last.split("/").at(-1)}, or it runs in the wrong order`]),
      ]),
  ];
}

/** Statements that lose data when the file runs. What a function will do later, when called, doesn't count. */
export function destructive(sql) {
  const plain = sql
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/create\s+(?:or\s+replace\s+)?(?:function|procedure)[\s\S]*?\bas\s+(\$\w*\$)[\s\S]*?\1/gi, "");
  return [
    /\bdrop\s+(?:table|column|schema|type|view|materialized\s+view)\b[^;]*/gi,
    /(?<=^|;|\bbegin|\bthen)\s*truncate\b[^;]*/gi, // not "revoke truncate"
    /\bdelete\s+from\b[^;]*/gi,
    /\balter\s+column\s+\w+\s+(?:set\s+data\s+)?type\b[^;]*/gi,
  ].flatMap((re) => (plain.match(re) ?? []).map((m) => m.replace(/\s+/g, " ").trim().slice(0, 80)));
}
