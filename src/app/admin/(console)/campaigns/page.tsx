import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, field, submitBtn } from "@/components/admin/action-form";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnNum } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveCampaign } from "./actions";
import { channels } from "./channels";

export const metadata: Metadata = { title: "ক্যাম্পেইন" };

const dhakaDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const daysAgo = (n: number) => dhakaDate(new Date(Date.now() - n * 86_400_000));

export default function CampaignsPage({ searchParams }: PageProps<"/admin/campaigns">) {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">ক্যাম্পেইন</h1>
        <p className="text-sm text-muted-foreground">
          বিজ্ঞাপনের লিংকে UTM দিলে প্রতিটি অর্ডার কোন ক্যাম্পেইন থেকে এসেছে তা এখানে দেখা যায়। বিজ্ঞাপন চালানো বা বাজেট খরচ
          এখান থেকে হয় না।
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Campaigns searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Report = {
  source: string;
  medium: string;
  campaign: string;
  landing: string;
  orders: number;
  delivered: number;
  revenue: number;
};
type Campaign = {
  id: string;
  name: string;
  channel: keyof typeof channels;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string;
  budget: number | null;
  starts_at: string | null;
  ends_at: string | null;
  notes: string | null;
};

const label = "grid gap-1 text-xs text-muted-foreground";

function CampaignFields({ c }: { c?: Campaign }) {
  return (
    <div className="grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {c ? <input type="hidden" name="id" value={c.id} /> : null}
      <label className={label}>
        নাম
        <input name="name" required defaultValue={c?.name} className={field} />
      </label>
      <label className={label}>
        চ্যানেল
        <select name="channel" defaultValue={c?.channel ?? "facebook"} className={field}>
          {Object.entries(channels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        utm_source
        <input name="utm_source" defaultValue={c?.utm_source ?? ""} placeholder="facebook" className={field} />
      </label>
      <label className={label}>
        utm_medium
        <input name="utm_medium" defaultValue={c?.utm_medium ?? ""} placeholder="paid_social" className={field} />
      </label>
      <label className={label}>
        utm_campaign
        <input
          name="utm_campaign"
          required
          defaultValue={c?.utm_campaign}
          placeholder="eid-offer-2026"
          className={field}
        />
      </label>
      <label className={label}>
        বাজেট (৳, শুধু হিসাবের জন্য)
        <input
          name="budget"
          type="number"
          min="0"
          defaultValue={c?.budget != null ? c.budget / 100 : ""}
          className={field}
        />
      </label>
      <label className={label}>
        শুরু
        <input
          name="starts_at"
          type="date"
          defaultValue={c?.starts_at ? dhakaDate(new Date(c.starts_at)) : ""}
          className={field}
        />
      </label>
      <label className={label}>
        শেষ
        <input
          name="ends_at"
          type="date"
          defaultValue={c?.ends_at ? dhakaDate(new Date(c.ends_at)) : ""}
          className={field}
        />
      </label>
      <label className={`${label} sm:col-span-2 lg:col-span-3`}>
        নোট
        <input name="notes" defaultValue={c?.notes ?? ""} className={field} />
      </label>
      <button type="submit" className={submitBtn}>
        {c ? "সংরক্ষণ" : "যোগ করুন"}
      </button>
    </div>
  );
}

async function Campaigns({ searchParams }: Pick<PageProps<"/admin/campaigns">, "searchParams">) {
  const ctx = await requirePermission("marketing.read");
  const sp = await searchParams;
  const from = isDate(sp.from) ? sp.from : daysAgo(30);
  const to = isDate(sp.to) ? sp.to : daysAgo(0);
  const db = await createSupabaseServerClient();
  const [{ data: report, error }, { data: list }] = await Promise.all([
    db.rpc("admin_campaign_report", { p_from: from, p_to: to }),
    db.from("campaigns").select("*").order("created_at", { ascending: false }).returns<Campaign[]>(),
  ]);
  const rows = (report ?? []) as Report[];
  const byCampaign = new Map(rows.filter((r) => r.campaign).map((r) => [r.campaign, r]));
  const canWrite = can(ctx, "marketing.write");
  return (
    <>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <form className="flex flex-wrap items-end gap-2">
          <h2 className="mr-auto font-medium">উৎস অনুযায়ী অর্ডার</h2>
          <label className={label}>
            থেকে
            <input type="date" name="from" defaultValue={from} className={field} />
          </label>
          <label className={label}>
            পর্যন্ত
            <input type="date" name="to" defaultValue={to} className={field} />
          </label>
          <button type="submit" className={submitBtn}>
            দেখুন
          </button>
        </form>
        {error ? <p className="text-sm text-destructive">রিপোর্ট লোড করা যায়নি।</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2 font-medium">উৎস</th>
                <th className="p-2 font-medium">মাধ্যম</th>
                <th className="p-2 font-medium">ক্যাম্পেইন</th>
                <th className="p-2 font-medium">পাতা</th>
                <th className="p-2 text-right font-medium">অর্ডার</th>
                <th className="p-2 text-right font-medium">ডেলিভারি</th>
                <th className="p-2 text-right font-medium">বিক্রি</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="p-2">{r.source}</td>
                  <td className="p-2">{r.medium || "—"}</td>
                  <td className="p-2">{r.campaign || "—"}</td>
                  <td className="p-2 text-xs text-muted-foreground">{r.landing}</td>
                  <td className="tabular p-2 text-right">{bnNum(Number(r.orders))}</td>
                  <td className="tabular p-2 text-right">{bnNum(Number(r.delivered))}</td>
                  <td className="tabular p-2 text-right">{formatBDT(Number(r.revenue))}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    এই সময়ে কোনো অর্ডার নেই।
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {canWrite ? (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-medium">নতুন ক্যাম্পেইন</h2>
          <ActionForm action={saveCampaign} resetOnSuccess>
            <CampaignFields />
          </ActionForm>
        </section>
      ) : null}

      <ul className="divide-y rounded-lg border bg-card text-sm">
        {(list ?? []).map((c) => {
          const r = byCampaign.get(c.utm_campaign);
          return (
            <li key={c.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium">{c.name}</span>
                <span className="text-muted-foreground">{channels[c.channel]}</span>
                <code className="text-xs">utm_campaign={c.utm_campaign}</code>
                <span className="ml-auto">
                  {bnNum(Number(r?.orders ?? 0))}টি অর্ডার, {formatBDT(Number(r?.revenue ?? 0))}
                  {c.budget ? `, বাজেট ${formatBDT(c.budget)}` : ""}
                </span>
              </div>
              {canWrite ? (
                <details>
                  <summary className="cursor-pointer text-xs text-primary">সম্পাদনা</summary>
                  <ActionForm action={saveCampaign} className="mt-2">
                    <CampaignFields c={c} />
                  </ActionForm>
                </details>
              ) : null}
            </li>
          );
        })}
        {!list?.length ? <li className="p-6 text-center text-muted-foreground">এখনো কোনো ক্যাম্পেইন নেই।</li> : null}
      </ul>
    </>
  );
}
