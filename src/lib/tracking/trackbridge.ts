/** TrackBridge, the owner's own tracking service: its script reads the dataLayer and reports to Meta from a server. */
export const TRACKBRIDGE_ORIGIN = "https://trackbridge-api.vercel.app";
const LIVE_SITE_ID = "sadidmartbd-e6ab20";

/**
 * The site id to load, or "" for none. Ids are public. Only the live shop has one of its own accord, so tests, local
 * copies and previews on another address report nothing. NEXT_PUBLIC_TRACKBRIDGE_SITE_ID="off" turns it off.
 */
export function trackbridgeSiteId(siteUrl: string | undefined, env: string | undefined) {
  const id = env?.trim() || (/^https:\/\/(www\.)?sadidmartbd\.com\/?$/.test(siteUrl?.trim() ?? "") ? LIVE_SITE_ID : "");
  return /^[a-z0-9]+(-[a-z0-9]+)+$/.test(id) ? id : "";
}
