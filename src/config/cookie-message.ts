/**
 * Whether visitors are asked about cookies. Off at the owner's request (31 Dec 2026).
 * While it is off, consent is granted by default: Tag Manager loads on the first visit and a purchase carries the
 * customer (user_data), without a question. Visitors who send Do Not Track, who declined before, or who press Cookie
 * settings stay out. Turning it on brings the question back; nothing else has to change.
 */
export const SHOW_COOKIE_MESSAGE: boolean = false;
