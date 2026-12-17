import "server-only";

const GRAPH = (process.env.META_GRAPH_VERSION || "v21.0").replace(/[^v0-9.]/g, "");

export function facebookConfigured() {
  return !!process.env.META_PAGE_ID && !!process.env.META_PAGE_ACCESS_TOKEN;
}

export class FacebookError extends Error {}

/**
 * Posts a video to the Facebook Page by its public HTTPS address, through the official Graph API.
 * With `scheduleAt` the post is created unpublished and Facebook publishes it at that time.
 * Returns the post id only when Facebook answers with one; anything else throws.
 */
export async function publishPageVideo(o: {
  videoUrl: string;
  description: string;
  scheduleAt?: Date;
  fetchImpl?: typeof fetch;
}): Promise<{ id: string }> {
  const pageId = process.env.META_PAGE_ID;
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  if (!pageId || !token)
    throw new FacebookError("Facebook is not connected: META_PAGE_ID and META_PAGE_ACCESS_TOKEN are missing.");
  if (!/^https:\/\//.test(o.videoUrl)) throw new FacebookError("The video address must start with https://.");
  const body = new URLSearchParams({ file_url: o.videoUrl, description: o.description, access_token: token });
  if (o.scheduleAt) {
    const secs = Math.floor(o.scheduleAt.getTime() / 1000);
    const now = Math.floor(Date.now() / 1000);
    if (secs < now + 600 || secs > now + 30 * 86400) {
      throw new FacebookError("Facebook only schedules posts from 10 minutes to 30 days ahead.");
    }
    body.set("published", "false");
    body.set("scheduled_publish_time", String(secs));
  }
  const res = await (o.fetchImpl ?? fetch)(`https://graph.facebook.com/${GRAPH}/${encodeURIComponent(pageId)}/videos`, {
    method: "POST",
    body,
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok || !json.id) {
    throw new FacebookError(json.error?.message?.slice(0, 300) || `Facebook answered HTTP ${res.status}.`);
  }
  return { id: json.id };
}
