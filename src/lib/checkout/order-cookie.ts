import "server-only";
import { cookies } from "next/headers";

/**
 * The browser's last order, `<number>.<secret>`, in a cookie scripts can't read. It opens that order's confirmation and
 * details pages without the secret standing in their addresses, where ad tags would read it.
 */
export const ORDER_COOKIE = "sm_order";
const DAYS = 7;

/** Only in a Server Action or Route Handler: pages can't set cookies. */
export async function rememberOrder(number: string, token: string): Promise<void> {
  (await cookies()).set(ORDER_COOKIE, `${number}.${token}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * DAYS,
    path: "/",
  });
}

/** The secret of this order if this browser placed it, otherwise empty. */
export async function orderToken(number: string): Promise<string> {
  const saved = (await cookies()).get(ORDER_COOKIE)?.value ?? "";
  const dot = saved.lastIndexOf(".");
  return dot > 0 && saved.slice(0, dot) === number ? saved.slice(dot + 1) : "";
}
