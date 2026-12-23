"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import { staffRoles } from "@/lib/auth/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type StaffState = { ok?: string; error?: string };

/**
 * Adds a staff member. The insert runs with the manager's own session, so the database's
 * rank rule applies: managers can only grant roles below their own (Super Admins grant any).
 * A new email gets a Supabase invite first; only that call uses the service role.
 */
export async function addStaff(_: StaffState, form: FormData): Promise<StaffState> {
  const ctx = await requirePermission("staff.manage");
  const parsed = z
    .object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), role: z.enum(staffRoles) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  let { data: userId } = await db.rpc("admin_find_user", { p_email: parsed.data.email });
  let invited = false;
  if (!userId) {
    try {
      const admin = createSupabaseAdminClient();
      const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
        redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/account/reset-password`,
      });
      if (error || !data.user)
        return { error: "Couldn't send an invite. Check that email sending is set up in Supabase." };
      userId = data.user.id;
      invited = true;
    } catch {
      return {
        error:
          "Inviting new people needs the Supabase service key. Ask them to create an account first, then add them.",
      };
    }
  }
  const { data: role } = await db.from("roles").select("id").eq("key", parsed.data.role).single();
  const { error } = await db
    .from("staff_members")
    .upsert({ user_id: userId, role_id: role?.id, active: true, invited_by: ctx.userId });
  if (error)
    return { error: error.code === "42501" ? "You can only give roles below your own." : "Couldn't add this person." };
  revalidatePath("/admin/staff");
  return {
    ok: invited ? `Invite sent to ${parsed.data.email}.` : `${parsed.data.email} now has staff access.`,
  };
}

/** Changes a colleague's role, or takes their access away or gives it back. The database only allows it below your own rank. */
export async function updateStaff(_: StaffState, form: FormData): Promise<StaffState> {
  await requirePermission("staff.manage");
  const parsed = z
    .object({
      userId: z.string().uuid(),
      role: z.enum(staffRoles).optional(),
      active: z.enum(["true", "false"]).optional(),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Reload the page and try again." };
  const p = parsed.data;
  const db = await createSupabaseServerClient();
  const patch: { role_id?: number; active?: boolean } = {};
  if (p.role) {
    const { data: role } = await db.from("roles").select("id").eq("key", p.role).single();
    if (!role) return { error: "The role couldn't be read. Try again." };
    patch.role_id = role.id;
  }
  if (p.active) patch.active = p.active === "true";
  const { data, error } = await db.from("staff_members").update(patch).eq("user_id", p.userId).select("user_id");
  if (error || !data.length)
    return {
      error:
        !error || error.code === "42501"
          ? "You can only change people below your own role."
          : "Couldn't save. Try again.",
    };
  revalidatePath("/admin/staff");
  return { ok: p.role ? "Role changed." : p.active === "true" ? "Access given back." : "Access removed." };
}
