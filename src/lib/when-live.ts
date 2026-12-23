/** What saving a storefront setting answers. `look` is the code the public pages must carry once they show it. */
export type LiveResult = { ok?: string; error?: string; look?: string };

const NOT_YET =
  "Saved, but the website still shows the old version. Open Performance and press “Refresh the storefront now”.";

/** Opens the public homepage the way a visitor does, and says "saved" only when it already has the saved settings. */
export async function whenLive<T extends LiveResult>(r: T): Promise<T> {
  if (!r.ok || !r.look) return r;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((done) => setTimeout(done, attempt * 700));
    try {
      const page = await fetch("/", { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(8000) });
      if (page.ok && (await page.text()).includes(`data-look="${r.look}"`)) return r;
    } catch {
      // No connection for a moment: tried again.
    }
  }
  return { ...r, ok: NOT_YET };
}
