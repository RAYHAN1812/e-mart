import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateStaff } from "./actions";
import { AddStaffForm } from "./add-form";

export const metadata: Metadata = { title: "স্টাফ" };

export default function StaffPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold">স্টাফ</h1>
      <Suspense fallback={<Skeleton className="h-[50vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

type Member = {
  user_id: string;
  email: string;
  full_name: string | null;
  role_key: string;
  role_name: string;
  role_rank: number;
  active: boolean;
};

async function Content() {
  const ctx = await requirePermission("staff.manage");
  const db = await createSupabaseServerClient();
  const [{ data: members }, { data: roles }] = await Promise.all([
    db.rpc("admin_staff_list"),
    db.from("roles").select("key, name, description, rank").order("rank", { ascending: false }),
  ]);
  const myRank = ((members ?? []) as Member[]).find((m) => m.user_id === ctx.userId)?.role_rank ?? 0;
  const grantable = (roles ?? []).filter((r) => myRank === 100 || r.rank < myRank);
  return (
    <>
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 text-sm font-medium">কাউকে যোগ করুন</h2>
        <AddStaffForm roles={grantable} />
        <p className="mt-2 text-xs text-muted-foreground">
          আপনার নিচের ভূমিকাগুলো দিতে পারবেন। নতুন ইমেইলে পাসওয়ার্ড সেট করার আমন্ত্রণ যাবে।
        </p>
      </section>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[700px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-normal">ব্যক্তি</th>
              <th className="px-4 py-2.5 font-normal">ভূমিকা</th>
              <th className="px-4 py-2.5 font-normal">অ্যাক্সেস</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {((members ?? []) as Member[]).map((m) => {
              const editable = m.user_id !== ctx.userId && (myRank === 100 || m.role_rank < myRank);
              return (
                <tr key={m.user_id}>
                  <td className="px-4 py-2.5">
                    {m.full_name ?? m.email}
                    {m.full_name ? <span className="block text-xs text-muted-foreground">{m.email}</span> : null}
                    {m.user_id === ctx.userId ? <span className="text-xs text-muted-foreground"> (আপনি)</span> : null}
                  </td>
                  <td className="px-4 py-2.5">
                    {editable ? (
                      <form action={updateStaff} className="flex items-center gap-2">
                        <input type="hidden" name="userId" value={m.user_id} />
                        <select
                          name="role"
                          defaultValue={m.role_key}
                          aria-label={`${m.email}-এর ভূমিকা`}
                          className="h-8 rounded-md border border-input bg-background px-2"
                        >
                          {grantable.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="text-primary hover:underline">
                          পরিবর্তন
                        </button>
                      </form>
                    ) : (
                      m.role_name
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    {m.active ? <Badge tone="success">চালু</Badge> : <Badge tone="neutral">সরানো হয়েছে</Badge>}
                    {editable ? (
                      <form action={updateStaff} className="ml-3 inline">
                        <input type="hidden" name="userId" value={m.user_id} />
                        <input type="hidden" name="active" value={String(!m.active)} />
                        <button
                          type="submit"
                          className={m.active ? "text-destructive hover:underline" : "text-primary hover:underline"}
                        >
                          {m.active ? "অ্যাক্সেস সরান" : "অ্যাক্সেস ফিরিয়ে দিন"}
                        </button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-2 text-sm font-medium">কোন ভূমিকা কী করতে পারে</h2>
        <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[180px_1fr]">
          {(roles ?? []).map((r) => (
            <div key={r.key} className="contents">
              <dt className="font-medium">{r.name}</dt>
              <dd className="text-muted-foreground">{r.description}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
