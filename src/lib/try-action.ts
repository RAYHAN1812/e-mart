import { unstable_rethrow } from "next/navigation";

export const NO_ANSWER = "No answer from the shop. Check your connection, then try again.";

/**
 * Waits for a server action. Without an answer (no connection, or the shop is being updated) it gives a message instead of
 * the error page, which would throw away what was typed. Redirects, such as to the sign-in page, still happen.
 */
export async function tryAction<T extends { error?: string }>(answer: Promise<T>): Promise<T | { error: string }> {
  try {
    return await answer;
  } catch (e) {
    unstable_rethrow(e);
    return { error: NO_ANSWER };
  }
}
