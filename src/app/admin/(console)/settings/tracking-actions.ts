"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { gtmIdSchema, TRACKING_KEY, TRACKING_TAG } from "@/lib/tracking/config";

export type TrackingState = { ok?: string; error?: string };

const schema = z.object({
  gtmEnabled: z.boolean(),
  gtmId: z.string().trim().max(20),
  ecommerce: z.boolean(),
});

export async function saveTrackingSettings(_: TrackingState, f: FormData): Promise<TrackingState> {
  await requirePermission("settings.write");
  const parsed = schema.safeParse({
    gtmEnabled: f.get("gtmEnabled") === "on",
    gtmId: String(f.get("gtmId") ?? ""),
    ecommerce: f.get("ecommerce") === "on",
  });
  if (!parsed.success) return { error: "Check the values." };
  let gtmId = parsed.data.gtmId;
  if (parsed.data.gtmEnabled || gtmId) {
    const id = gtmIdSchema.safeParse(gtmId);
    if (!id.success) return { error: id.error.issues[0]?.message ?? "Use a container id like GTM-ABC123." };
    gtmId = id.data;
  }
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("settings")
    .update({ value: { gtmEnabled: parsed.data.gtmEnabled, gtmId, ecommerce: parsed.data.ecommerce } })
    .eq("key", TRACKING_KEY);
  if (error) return { error: "Couldn't save. Apply the latest database update if this keeps happening." };
  updateTag(TRACKING_TAG);
  revalidatePath("/admin/settings");
  return { ok: "Saved. The storefront uses it now." };
}
