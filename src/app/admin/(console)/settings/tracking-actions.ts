"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { requirePermission } from "@/lib/auth/session";
import { saveSettings } from "@/lib/settings/write";
import { checkContainer } from "@/lib/tracking/check-container";
import { gtmIdSchema, TRACKING_KEY, TRACKING_TAG } from "@/lib/tracking/config";
import { getTrackingConfig } from "@/lib/tracking/get-config";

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
  const error = await saveSettings(f.get("versions"), {
    [TRACKING_KEY]: {
      value: { gtmEnabled: parsed.data.gtmEnabled, gtmId, ecommerce: parsed.data.ecommerce },
      isPublic: true,
    },
  });
  if (error) return { error };
  refreshShop(TRACKING_TAG);
  revalidatePath("/admin/settings");
  return { ok: "Saved. The storefront uses it now." };
}

/** Asks Google whether the saved container can be loaded. Changes nothing. */
export async function checkTagManager(): Promise<TrackingState> {
  await requirePermission("settings.read");
  const { gtmId } = await getTrackingConfig();
  if (!gtmId) return { error: "Tag Manager is off. Switch it on and save first." };
  switch (await checkContainer(gtmId)) {
    case "published":
      return { ok: `Google has ${gtmId} published. Visitors load it on their first visit.` };
    case "missing":
      return {
        error: `Google has nothing published under ${gtmId}. Check the id. If it is right, press Submit in Tag Manager once.`,
      };
    default:
      return { error: "Google didn't answer. Try again in a minute." };
  }
}
