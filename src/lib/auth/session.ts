import "server-only";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { can, type Permission, type StaffContext } from "./permissions";

/**
 * The verified user (checked with Supabase Auth, not just the cookie), or null.
 * Cached per request, so layouts and pages can all ask without extra auth calls.
 */
export const getCurrentUser = cache(async function getCurrentUser() {
  if (!isSupabaseConfigured) return null;
  // Session checks read the clock, so they always run at request time.
  await connection();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

export const getStaffContext = cache(async function getStaffContext(): Promise<StaffContext | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_staff_context");
  if (error || !data) return null;
  const row = data as { role: StaffContext["role"]; permissions: Permission[] };
  return { userId: user.id, email: user.email ?? null, role: row.role, permissions: row.permissions };
});

/** Use at the top of every admin page and server action. The database enforces the same rules via RLS. */
export async function requirePermission(perm: Permission): Promise<StaffContext> {
  const ctx = await getStaffContext();
  if (!ctx) redirect("/admin/login");
  if (!can(ctx, perm)) forbidden();
  return ctx;
}

/** Any active staff member, whatever their role. */
export async function requireStaff(): Promise<StaffContext> {
  const ctx = await getStaffContext();
  if (!ctx) redirect("/admin/login");
  return ctx;
}
