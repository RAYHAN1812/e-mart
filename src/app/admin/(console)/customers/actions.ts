"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type NoteState = { ok?: string; error?: string };

export async function addCustomerNote(_: NoteState, form: FormData): Promise<NoteState> {
  const ctx = await requirePermission("customers.write");
  const parsed = z
    .object({
      customerId: z.string().uuid(),
      kind: z.enum(["note", "support"]),
      body: z.string().trim().min(1, "Write a note").max(4000),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { error } = await db.from("customer_notes").insert({
    customer_id: parsed.data.customerId,
    kind: parsed.data.kind,
    body: parsed.data.body,
    author_id: ctx.userId,
  });
  if (error) return { error: "The note couldn't be saved." };
  revalidatePath(`/admin/customers/${parsed.data.customerId}`);
  return { ok: "Saved." };
}

/** Blocked customers can't place new orders; place_order refuses them. */
export async function setBlocked(_: NoteState, form: FormData): Promise<NoteState> {
  await requirePermission("customers.write");
  const parsed = z
    .object({ customerId: z.guid(), blocked: z.enum(["true", "false"]) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Reload the page and try again." };
  const blocked = parsed.data.blocked === "true";
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("customers")
    .update({ is_blocked: blocked })
    .eq("id", parsed.data.customerId)
    .select("id");
  if (error || !data.length) return { error: "The customer couldn't be changed. Try again." };
  revalidatePath(`/admin/customers/${parsed.data.customerId}`);
  return { ok: blocked ? "Customer blocked." : "Customer unblocked." };
}
