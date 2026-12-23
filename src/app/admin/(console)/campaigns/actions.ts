"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { channels, type Channel } from "./channels";

const utm = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]*$/, "UTM may only use lowercase letters, numbers, - _ .")
  .max(80);

const schema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(1, "Enter a name").max(120),
  channel: z.enum(Object.keys(channels) as [Channel, ...Channel[]]),
  utm_source: utm.optional(),
  utm_medium: utm.optional(),
  utm_campaign: utm.min(1, "Enter utm_campaign"),
  budget: z.coerce.number().min(0).optional().or(z.literal("")),
  starts_at: z.string().optional(),
  ends_at: z.string().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function saveCampaign(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requirePermission("marketing.write");
  const p = schema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const { id, ...v } = p.data;
  const row = {
    name: v.name,
    channel: v.channel,
    utm_source: v.utm_source || null,
    utm_medium: v.utm_medium || null,
    utm_campaign: v.utm_campaign,
    budget: v.budget === "" || v.budget === undefined ? null : Math.round(v.budget * 100),
    starts_at: v.starts_at ? `${v.starts_at}T00:00:00+06:00` : null,
    ends_at: v.ends_at ? `${v.ends_at}T23:59:59+06:00` : null,
    notes: v.notes || null,
  };
  const db = await createSupabaseServerClient();
  const { data, error } = id
    ? await db.from("campaigns").update(row).eq("id", id).select("id")
    : await db
        .from("campaigns")
        .insert({ ...row, created_by: ctx.userId })
        .select("id");
  if (error) return { error: error.code === "23505" ? "This utm_campaign is already used." : "Couldn't save." };
  if (!data.length) return { error: "This campaign was deleted meanwhile. Reload the page." };
  revalidatePath("/admin/campaigns");
  return { ok: id ? "Updated." : "Campaign added." };
}
