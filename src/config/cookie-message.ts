/**
 * Whether visitors are asked about cookies. Off at the owner's request (31 Dec 2026).
 * While it is off nobody new can accept, so Tag Manager and the Meta Pixel don't load for them and no customer data
 * (user_data) is sent. Turning it on brings the message back; nothing else has to change.
 */
export const SHOW_COOKIE_MESSAGE: boolean = false;
