import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AutoRefresh } from "./auto-refresh";

export const metadata: Metadata = { title: "Live analytics" };

type Overview = {
  active_now: number;
  last_5_min: number;
  visitors_today: number;
  sessions_today: number;
  page_views_today: number;
  product_views_today: number;
  checkout_visits_today: number;
  orders_today: number;
  new_visitors_today: number;
  top_pages: { path: string; views: number }[];
  sources: { source: string; sessions: number }[];
  devices: { device: string; sessions: number }[];
  countries: { country: string; sessions: number }[];
  daily: { day: string; visitors: number; page_views: number }[];
  feed: { session: string; kind: string; path: string; device: string; created_at: string }[];
};

const feedText: Record<string, string> = {
  home: "opened the homepage",
  category: "visited a category",
  product: "viewed a product",
  search: "searched the shop",
  cart: "opened the cart",
  checkout: "opened checkout",
  order_complete: "completed an order",
  other: "visited a page",
};

export default function AnalyticsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-xl font-semibold">Live analytics</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString("en-US")}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function List({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-2 font-medium">{title}</h2>
      <ul className="space-y-1 text-sm">
        {rows.map(([k, n]) => (
          <li key={k} className="flex justify-between gap-3">
            <span className="truncate">{k}</span>
            <span className="text-muted-foreground tabular-nums">{n}</span>
          </li>
        ))}
        {rows.length === 0 ? <li className="text-muted-foreground">No data yet.</li> : null}
      </ul>
    </section>
  );
}

async function Content() {
  await requirePermission("reports.read");
  const { data, error } = await createSupabaseAdminClient().rpc("analytics_overview");
  if (error) console.error("analytics_overview failed", error.code, error.message);
  const missing =
    !!error && (error.code === "PGRST202" || error.code === "42883" || /analytics_overview/.test(error.message));
  if (error && !missing)
    return (
      <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive">
        Live analytics couldn&apos;t be loaded just now. Check the server log for &quot;analytics_overview failed&quot;.
      </p>
    );
  if (!data)
    return (
      <p className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
        Live analytics isn&apos;t set up on this database yet. Apply the migration{" "}
        <code>20261217000100_live_analytics.sql</code> to turn it on.
      </p>
    );
  const o = data as Overview;
  const returning = Math.max(o.visitors_today - o.new_visitors_today, 0);
  return (
    <>
      <AutoRefresh />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active now" value={o.active_now} hint="Last 2 minutes" />
        <Stat label="Last 5 minutes" value={o.last_5_min} hint="Distinct sessions" />
        <Stat
          label="Visitors today"
          value={o.visitors_today}
          hint={`${o.new_visitors_today} new, ${returning} returning`}
        />
        <Stat label="Page views today" value={o.page_views_today} />
        <Stat label="Product page views" value={o.product_views_today} />
        <Stat label="Checkout visits" value={o.checkout_visits_today} hint="Distinct sessions" />
        <Stat label="Orders placed" value={o.orders_today} hint="From the orders table" />
        <Stat label="Sessions today" value={o.sessions_today} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <List title="Most visited pages today" rows={o.top_pages.map((p) => [p.path, p.views])} />
        <List title="Traffic sources (sessions)" rows={o.sources.map((s) => [s.source, s.sessions])} />
        <List title="Devices (sessions)" rows={o.devices.map((d) => [d.device, d.sessions])} />
        <List title="Countries (sessions)" rows={o.countries.map((c) => [c.country, c.sessions])} />
        <List
          title="Last 7 days (visitors)"
          rows={o.daily.map((d) => [`${d.day} · ${d.page_views} views`, d.visitors])}
        />
      </div>
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-2 font-medium">Live activity</h2>
        <ul className="divide-y text-sm">
          {o.feed.map((f, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-3 py-1.5">
              <span className="w-20 shrink-0 text-xs text-muted-foreground tabular-nums">
                {new Date(f.created_at).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka" })}
              </span>
              <span>
                Visitor <span className="font-mono">{f.session}</span> ({f.device}) {feedText[f.kind] ?? feedText.other}
              </span>
              <span className="truncate text-muted-foreground">{f.path}</span>
            </li>
          ))}
          {o.feed.length === 0 ? <li className="py-3 text-muted-foreground">No visits recorded yet.</li> : null}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Visitors are anonymous random ids. No names, phone numbers, addresses or order numbers are stored, and
          visitors who send Do Not Track are not counted. Session replay is not enabled.
        </p>
      </section>
    </>
  );
}
