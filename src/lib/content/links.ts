/** A link staff may put on a picture or button: a page of this shop, or a secure address elsewhere. */
export const isShopLink = (link: string) =>
  (link.startsWith("/") && !link.startsWith("//") && !link.includes("\\")) || /^https:\/\/[^\s]+$/.test(link);
