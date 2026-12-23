"use server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verificationSettingsSchema, VERIFICATION_KEY } from "@/lib/checkout/verification-settings";

export type VerificationState = { ok?: string; error?: string };

export async function saveVerificationSettings(_: VerificationState, f: FormData): Promise<VerificationState> {
  await requirePermission("settings.write");
  const rate = String(f.get("minSteadfastRate") ?? "").trim();
  const parsed = verificationSettingsSchema.safeParse({
    enabled: f.get("enabled") === "on",
    minSteadfastRate: rate === "" ? NaN : Number(rate),
    onLowRate: f.get("onLowRate"),
    onNoHistory: f.get("onNoHistory"),
    onSteadfastUnavailable: f.get("onSteadfastUnavailable"),
    fraudCheckerEnabled: f.get("fraudCheckerEnabled") === "on",
    onFraudCheckerUnavailable: f.get("onFraudCheckerUnavailable"),
    timeoutSeconds: Number(f.get("timeoutSeconds")),
  });
  if (!parsed.success)
    return { error: "Check the values: the minimum rate must be 0 to 100, and the waiting time 2 to 10 seconds." };
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("settings")
    .upsert({ key: VERIFICATION_KEY, value: parsed.data }, { onConflict: "key" });
  if (error) return { error: "Couldn't save. Apply the latest database update if this keeps happening." };
  revalidatePath("/admin/settings");
  return { ok: "Saved. It applies to the next checkout." };
}
