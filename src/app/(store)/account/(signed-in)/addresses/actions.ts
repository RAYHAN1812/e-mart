"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** RLS limits deletes to the signed-in customer's own addresses. */
export async function deleteAddress(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const db = await createSupabaseServerClient();
  await db.from("addresses").delete().eq("id", id.data);
  revalidatePath("/account/addresses");
}
