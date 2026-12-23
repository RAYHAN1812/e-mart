import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Short display names (the part of the email before @) for staff ids, for comment authors and history. */
export async function staffNames(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (!unique.length) return names;
  const db = createSupabaseAdminClient();
  await Promise.all(
    unique.map(async (id) => {
      const { data } = await db.auth.admin.getUserById(id);
      const email = data.user?.email;
      names.set(id, email ? email.split("@")[0]! : "Admin");
    }),
  );
  return names;
}
