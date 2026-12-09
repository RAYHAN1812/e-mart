import { z } from "zod";

/** Page body format stored in `pages.body`. Admins edit these blocks; nothing is rendered as raw HTML. */
export const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), text: z.string().min(1).max(200) }),
  z.object({ type: z.literal("paragraph"), text: z.string().min(1).max(5000) }),
  z.object({ type: z.literal("list"), items: z.array(z.string().min(1).max(1000)).min(1).max(50) }),
  z.object({ type: z.literal("faq"), question: z.string().min(1).max(300), answer: z.string().min(1).max(3000) }),
]);
export type Block = z.infer<typeof blockSchema>;

/** Keeps the valid blocks and drops anything malformed, so one bad block never breaks a page. */
export function parseBlocks(body: unknown): Block[] {
  if (!Array.isArray(body)) return [];
  return body.flatMap((b) => {
    const r = blockSchema.safeParse(b);
    return r.success ? [r.data] : [];
  });
}
