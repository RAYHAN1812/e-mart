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

/**
 * Plain-text format staff use to edit pages:
 *   ## Heading
 *   - list item
 *   Q: question  /  A: answer
 * Anything else is a paragraph; blank lines separate blocks.
 */
export function textToBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) continue;
    if (lines.length === 1 && lines[0].startsWith("## "))
      blocks.push({ type: "heading", text: lines[0].slice(3).trim() });
    else if (lines.every((l) => l.startsWith("- ")))
      blocks.push({ type: "list", items: lines.map((l) => l.slice(2).trim()) });
    else if (lines[0].startsWith("Q:") && lines.some((l) => l.startsWith("A:"))) {
      const a = lines.findIndex((l) => l.startsWith("A:"));
      blocks.push({
        type: "faq",
        question: lines.slice(0, a).join(" ").slice(2).trim(),
        answer: lines.slice(a).join("\n").slice(2).trim(),
      });
    } else blocks.push({ type: "paragraph", text: lines.join("\n") });
  }
  return parseBlocks(blocks);
}

export function blocksToText(blocks: Block[]): string {
  return blocks
    .map((b) =>
      b.type === "heading"
        ? `## ${b.text}`
        : b.type === "list"
          ? b.items.map((i) => `- ${i}`).join("\n")
          : b.type === "faq"
            ? `Q: ${b.question}\nA: ${b.answer}`
            : b.text,
    )
    .join("\n\n");
}
