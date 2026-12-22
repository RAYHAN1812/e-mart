/** When each settings row was last changed, sent along with a form so a save can tell whether the page is out of date. */
export type SettingRow = { key: string; value: unknown; updated_at?: string | null };

export const versionsOf = (rows: SettingRow[], ...keys: string[]) =>
  JSON.stringify(Object.fromEntries(keys.map((k) => [k, rows.find((r) => r.key === k)?.updated_at ?? ""])));

export function parseVersions(raw: unknown): Record<string, string> {
  try {
    const v: unknown = JSON.parse(String(raw ?? ""));
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}
