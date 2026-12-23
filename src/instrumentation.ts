import type { Instrumentation } from "next";

/**
 * Every error the server didn't expect ends here. Only the page pattern is noted (/order/[number], not the real
 * address), because real addresses can hold order numbers. The reference is the code the visitor sees on screen.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME === "edge") return;
  const { noteProblem } = await import("@/lib/monitor");
  const digest = error && typeof error === "object" && "digest" in error ? String(error.digest) : undefined;
  await noteProblem("page", `${context.routeType} ${context.routePath}`, error, digest);
};
