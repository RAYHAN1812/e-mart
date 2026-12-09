"use client";

const KEY = "sm.attr.v1";
const TTL = 30 * 24 * 3600 * 1000;
const PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid"];

/** First-touch campaign data, kept 30 days and sent with the order so staff see where it came from. */
export function captureAttribution() {
  try {
    const url = new URL(window.location.href);
    const found: Record<string, string> = {};
    for (const p of PARAMS) {
      const v = url.searchParams.get(p);
      if (v) found[p] = v.slice(0, 300);
    }
    const current = readAttribution();
    if (Object.keys(found).length && !current) {
      found.landing_path = url.pathname.slice(0, 300);
      if (document.referrer) found.referrer = document.referrer.slice(0, 300);
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data: found }));
    }
  } catch {}
}

export function readAttribution(): Record<string, string> | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const v = JSON.parse(raw) as { at: number; data: Record<string, string> };
    if (Date.now() - v.at > TTL) return undefined;
    return v.data;
  } catch {
    return undefined;
  }
}

/** A random id kept for this tab's checkout, so drafts and the final order line up. */
export function sessionId(name: string) {
  try {
    const existing = sessionStorage.getItem(name);
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem(name, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export function resetSessionId(name: string) {
  try {
    sessionStorage.removeItem(name);
  } catch {}
}
