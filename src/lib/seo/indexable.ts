/** A store its owner keeps closed to search engines. Only the word "false" closes it; an empty flag never does. */
export function isClosed(flag: string | undefined = process.env.SITE_INDEXABLE): boolean {
  return (flag ?? "").trim().toLowerCase() === "false";
}

/**
 * Whether search engines may index this site. Only a real https address is indexed: localhost, preview copies on
 * *.vercel.app and any store whose `SITE_INDEXABLE` is "false" (a staging copy) ask search engines to stay out.
 */
export function isIndexable(siteUrl: string, flag: string | undefined = process.env.SITE_INDEXABLE): boolean {
  if (isClosed(flag)) return false;
  let url: URL;
  try {
    url = new URL(siteUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return !(host === "localhost" || host.endsWith(".vercel.app") || host.endsWith(".local"));
}
