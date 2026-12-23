import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type ProblemKind = "page" | "order" | "courier" | "fraud_check" | "webhook" | "media";

/** An error in one line without anything personal or secret: no phone numbers, emails, keys, addresses of pages. */
export function cleanMessage(error: unknown): string {
  const e = error as { message?: unknown; code?: unknown } | null;
  const text = typeof error === "string" ? error : typeof e?.message === "string" ? e.message : "Unknown error";
  const code = typeof e?.code === "string" ? ` (${e.code})` : "";
  return (
    (text + code)
      .replace(/\bhttps?:\/\/\S+/gi, "[address]")
      .replace(/[^\s"'<>]+@[^\s"'<>]+/g, "[email]")
      .replace(/\b[\w-]*(?:eyJ|sb_|sk_|key=|token=)[\w.\-=]*/gi, "[key]")
      .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "[id]")
      .replace(/\+?[\d০-৯][\d০-৯\s-]{5,}[\d০-৯]/g, "[number]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 300) || "Unknown error"
  );
}

/** Remembers when a problem was last saved, so a broken database isn't also flooded with notes about it. */
const lastNoted = new Map<string, number>();

/**
 * Notes that something failed: one line in the server log, and one counted row in Settings → Performance.
 * Never throws and never waits longer than two seconds, so it can't make a failure worse.
 */
export async function noteProblem(kind: ProblemKind, place: string, error: unknown, reference?: string) {
  const message = cleanMessage(error);
  console.error(JSON.stringify({ problem: kind, place, message, ...(reference ? { reference } : {}) }));
  const key = `${kind}|${place}|${message}`;
  if (Date.now() - (lastNoted.get(key) ?? 0) < 5_000) return;
  if (lastNoted.size > 500) lastNoted.clear();
  lastNoted.set(key, Date.now());
  try {
    await createSupabaseAdminClient()
      .rpc("note_problem", { p_kind: kind, p_place: place, p_message: message, p_reference: reference ?? null })
      .abortSignal(AbortSignal.timeout(2_000));
  } catch {
    // The line in the server log is enough.
  }
}
