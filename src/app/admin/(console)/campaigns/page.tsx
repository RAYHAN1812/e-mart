import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, field, SubmitButton, submitBtn } from "@/components/admin/action-form";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnNum, countOf } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveCampaign } from "./actions";
import { channels } from "./channels";

export const metadata: Metadata = { title: "Campaigns" };

const dhakaDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const daysAgo = (n: number) => dhakaDate(new Date(Date.now() - n * 86_400_000));

export default function CampaignsPage({ searchParams }: PageProps<"/admin/campaigns">) {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Campaigns</h1>
        <p className="text-sm text-muted-foreground">
          Add UTM tags to your ad links to see which campaign each order came from. Ads are not run and no budget is
          spent from here.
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
        Name
        <input name="name" required defaultValue={c?.name} className={field} />
      </label>
      <label className={label}>
        Channel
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
        Budget (৳, for records only)
        <input
          name="budget"
          type="number"
          min="0"
          defaultValue={c?.budget != null ? c.budget / 100 : ""}
          className={field}
        />
      </label>
      <label className={label}>
        Starts
        <input
          name="starts_at"
          type="date"
          defaultValue={c?.starts_at ? dhakaDate(new Date(c.starts_at)) : ""}
          className={field}
        />
      </label>
      <label className={label}>
        Ends
        <input
          name="ends_at"
          type="date"
          defaultValue={c?.ends_at ? dhakaDate(new Date(c.ends_at)) : ""}
          className={field}
        />
      </label>
      <label className={`${label} sm:col-span-2 lg:col-span-3`}>
        Note
        <input name="notes" defaultValue={c?.notes ?? ""} className={field} />
      </label>
      <SubmitButton>{c ? "Save" : "Add"}</SubmitButton>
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
    db.from("campaigns").select("*").order("created_at", { ascending: false }).returns<Campaign[]>().throwOnError(),
  ]);
  const rows = (report ?? []) as Report[];
  const shown = rows.slice(0, 100);
  // One campaign can have several rows: one for each source, medium and page it brought orders from.
  const byCampaign = new Map<string, { orders: number; sales: number }>();
  for (const r of rows) {
    const sum = byCampaign.get(r.campaign) ?? { orders: 0, sales: 0 };
    byCampaign.set(r.campaign, { orders: sum.orders + Number(r.orders), sales: sum.sales + Number(r.revenue) });
  }
  const canWrite = can(ctx, "marketing.write");
  return (
    <>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <form key={from + to} className="flex flex-wrap items-end gap-2">
          <h2 className="mr-auto font-medium">Orders by source</h2>
          <label className={label}>
            From
            <input type="date" name="from" defaultValue={from} className={field} />
          </label>
          <label className={label}>
            To
            <input type="date" name="to" defaultValue={to} className={field} />
          </label>
          <button type="submit" className={submitBtn}>
            Go
          </button>
        </form>
        {error ? <p className="text-sm text-destructive">Couldn’t load the report.</p> : null}
        <div role="region" aria-label="Sales by source" tabIndex={0} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2 font-medium">Source</th>
                <th className="p-2 font-medium">Medium</th>
                <th className="p-2 font-medium">Campaign</th>
                <th className="p-2 font-medium">Page</th>
                <th className="p-2 text-right font-medium">Orders</th>
                <th className="p-2 text-right font-medium">Delivered</th>
                <th className="p-2 text-right font-medium">Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((r, i) => (
                <tr key={i}>
                  <td className="p-2">{r.source === "সরাসরি / অজানা" ? "Direct / unknown" : r.source}</td>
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
                    No orders in this period.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Sales are orders that were not cancelled, returned or refunded, counted on the day they were placed.
          {rows.length > shown.length
            ? ` The ${shown.length} sources with the most orders are listed, out of ${rows.length}.`
            : ""}
        </p>
      </section>

      {canWrite ? (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-medium">New campaign</h2>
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
                  {countOf(r?.orders ?? 0, "order")}, {formatBDT(r?.sales ?? 0)}
                  {c.budget ? `, budget ${formatBDT(c.budget)}` : ""}
                </span>
              </div>
              {canWrite ? (
                <details>
                  <summary className="cursor-pointer text-xs text-primary">Edit</summary>
                  <ActionForm action={saveCampaign} className="mt-2">
                    <CampaignFields c={c} />
                  </ActionForm>
                </details>
              ) : null}
            </li>
          );
        })}
        {!list?.length ? <li className="p-6 text-center text-muted-foreground">No campaigns yet.</li> : null}
      </ul>
    </>
  );
}
