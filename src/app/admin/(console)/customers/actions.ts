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
      body: z.string().trim().min(1, "নোট লিখুন").max(4000),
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
  if (error) return { error: "নোট সংরক্ষণ করা যায়নি।" };
  revalidatePath(`/admin/customers/${parsed.data.customerId}`);
  return { ok: "সংরক্ষণ হয়েছে।" };
}

/** Blocked customers can't place new orders; place_order refuses them. */
export async function setBlocked(form: FormData) {
  await requirePermission("customers.write");
  const { customerId, blocked } = z
    .object({ customerId: z.string().uuid(), blocked: z.enum(["true", "false"]) })
    .parse(Object.fromEntries(form));
  const db = await createSupabaseServerClient();
  await db
    .from("customers")
    .update({ is_blocked: blocked === "true" })
    .eq("id", customerId);
  revalidatePath(`/admin/customers/${customerId}`);
}
