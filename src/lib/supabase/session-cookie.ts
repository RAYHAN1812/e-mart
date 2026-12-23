/**
 * How the sign-in session is stored. httpOnly keeps it out of reach of any script on the page; only the server reads it.
 * Secure is off only for a shop opened over plain http (this computer or a phone on the same Wi-Fi).
 */
export const sessionCookie = {
  path: "/",
  httpOnly: true,
  sameSite: "lax",
  secure: (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://"),
} as const;
