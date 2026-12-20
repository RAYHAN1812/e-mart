import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PhoneHistory = {
  phone: string;
  cancellations: {
    id: number;
    order_number: string;
    reason: string | null;
    cancelled_at: string;
    customer_name: string | null;
  }[];
  orders: { total: number; byStatus: Record<string, number> };
};

/** Normalises what staff type ("+8801…", "01…") to the stored 11-digit form, or null when it isn't a mobile number. */
export function normalizePhone(input: string): string | null {
  // Bangla digits (০-৯) become 0-9 first, so a number typed in Bangla works like any other.
  const latin = input.replace(/[\u09E6-\u09EF]/g, (c) => String(c.charCodeAt(0) - 0x09e6));
  const d = latin.replace(/\D/g, "");
  const local = d.startsWith("880") ? d.slice(2) : d;
  return /^01[3-9]\d{8}$/.test(local) ? local : null;
}

/** Internal history for one phone number: past cancellations with reasons, and this shop's order outcomes. */
export async function getPhoneHistory(phone: string): Promise<PhoneHistory> {
  const db = await createSupabaseServerClient();
  const [c, o] = await Promise.all([
    db
      .from("customer_cancellations")
      .select("id, order_number, reason, cancelled_at, customer_name")
      .eq("phone", phone)
      .order("cancelled_at", { ascending: false })
      .limit(100),
    db.from("orders").select("status").eq("phone", phone).limit(1000),
  ]);
  const byStatus: Record<string, number> = {};
  for (const r of o.data ?? []) byStatus[r.status as string] = (byStatus[r.status as string] ?? 0) + 1;
  return {
    phone,
    cancellations: (c.data ?? []) as PhoneHistory["cancellations"],
    orders: { total: o.data?.length ?? 0, byStatus },
  };
}
