import { z } from "zod";
import { SLOTS, type ContentDoc } from "./slots";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #006B43");
const slotValue = z.object({
  text: z.string().trim().max(400).optional(),
  hidden: z.boolean().optional(),
  sizeDesktop: z.number().int().min(10).max(72).optional(),
  sizeMobile: z.number().int().min(10).max(48).optional(),
  weight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)]).optional(),
  color: hex.optional(),
  align: z.enum(["left", "center", "right"]).optional(),
});

/** Validates a content document; unknown slot keys are dropped and each text is capped at its slot's own limit. */
export function parseContentDoc(input: unknown): { ok: true; doc: ContentDoc } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: true, doc: {} };
  const doc: ContentDoc = {};
  for (const def of SLOTS) {
    const raw = (input as Record<string, unknown>)[def.key];
    if (raw === undefined) continue;
    const r = slotValue.safeParse(raw);
    if (!r.success) return { ok: false, error: `${def.label}: ${r.error.issues[0]?.message ?? "invalid value"}` };
    if (r.data.text && r.data.text.length > def.maxLength)
      return { ok: false, error: `${def.label}: keep it under ${def.maxLength} characters.` };
    const v = Object.fromEntries(Object.entries(r.data).filter(([, x]) => x !== undefined && x !== ""));
    if (Object.keys(v).length) doc[def.key] = v as ContentDoc[string];
  }
  return { ok: true, doc };
}
