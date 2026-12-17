import "server-only";
import { getBrand } from "@/lib/brand/get-brand";
import { getCurrentUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CheckoutPrefill = {
  name: string;
  phone: string;
  email: string;
  address: { division: string; district: string; area: string; address: string };
};

/**
 * Saved details for a signed-in shopper, or null. Only an authenticated account is recognised
 * (never a phone number typed by a stranger), the data is read with the shopper's own session
 * so RLS applies, and the admin can switch the feature off in Settings.
 */
export async function getCheckoutPrefill(): Promise<CheckoutPrefill | null> {
  const brand = await getBrand();
  if (!brand.customerMemory) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  const db = await createSupabaseServerClient();
  const { data: c } = await db
    .from("customers")
    .select("id, full_name, phone, email")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!c) return null;
  const { data: a } = await db
    .from("addresses")
    .select("division, district, area, address_line")
    .eq("customer_id", c.id)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return {
    name: c.full_name,
    phone: c.phone,
    email: c.email ?? "",
    address: {
      division: a?.division ?? "",
      district: a?.district ?? "",
      area: a?.area ?? "",
      address: a?.address_line ?? "",
    },
  };
}
