import type { Brand } from "@/config/brand";
import { can } from "@/lib/auth/permissions";
import { SIGN_IN_LOG } from "@/lib/auth/sign-in-log";
import { mergeBrand } from "@/lib/brand/get-brand";
import { pathaoConfigured, pathaoMissing } from "@/lib/couriers/pathao";
import { steadfastDiagnostics } from "@/lib/couriers/steadfast";
import { currentTimeMs } from "@/lib/landing/layout";
import { LIMITS } from "@/lib/limits";
import { trackingUrl } from "@/lib/messages/server";
import { MESSAGES_KEY, parseMessages } from "@/lib/messages/templates";
import { versionsOf } from "@/lib/settings/versions";
import { parseStoreStatus, STORE_STATUS_KEY } from "@/lib/store-status/status";
import { countOf } from "@/lib/bn";
import { mediaUrl } from "@/lib/media";
import { leftOverPictures, type LeftOver } from "@/lib/stored-media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_IMAGE_BYTES } from "@/lib/uploads";
import { CustomerMessagesForm } from "./customer-messages-form";
import { StoreStatusForm } from "./forms";
import { Badge, Card, dhaka, Facts, More, valueOf, type PanelProps } from "./panel-parts";
import { QuickAction } from "./quick-action";

const yes = (ok: boolean, good: string, bad: string) => <Badge tone={ok ? "good" : "bad"}>{ok ? good : bad}</Badge>;

export async function CouriersPanel({ ctx }: PanelProps) {
  const db = await createSupabaseServerClient();
  const latest = async (courier: "steadfast" | "pathao") => {
    if (!can(ctx, "orders.read")) return null;
    const [booked, synced, event, failed] = await Promise.all([
      db
        .from("shipments")
        .select("booked_at")
        .eq("courier", courier)
        .not("consignment_id", "is", null)
        .order("booked_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("shipments")
        .select("last_synced_at")
        .eq("courier", courier)
        .not("last_synced_at", "is", null)
        .order("last_synced_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("shipment_events")
        .select("occurred_at, shipments!inner(courier)")
        .eq("shipments.courier", courier)
        .order("occurred_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("shipments")
        .select("booking_error, updated_at")
        .eq("courier", courier)
        .not("booking_error", "is", null)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    return {
      booked: booked.data?.booked_at as string | undefined,
      synced: synced.data?.last_synced_at as string | undefined,
      event: event.data?.occurred_at as string | undefined,
      failed: failed.data as { booking_error: string; updated_at: string } | null,
    };
  };
  const [sf, pt] = await Promise.all([latest("steadfast"), latest("pathao")]);
  const d = steadfastDiagnostics();
  const problems = [...new Set([...d.apiKeyIssues, ...d.secretKeyIssues])].map((x) => x.replaceAll("_", " "));
  if (d.keysIdentical) problems.push("the API key and secret key are the same");
  const activity = (a: typeof sf): [string, React.ReactNode][] =>
    a
      ? [
          ["Last successful booking", dhaka(a.booked)],
          ["Last status check that worked", dhaka(a.synced)],
          ["Last delivery update", dhaka(a.event)],
          [
            "Last booking problem",
            a.failed ? `${dhaka(a.failed.updated_at)}: ${a.failed.booking_error}` : "None recorded",
          ],
        ]
      : [];
  const pathaoSecret = process.env.PATHAO_WEBHOOK_SECRET?.trim();
  const sameSecret = !!pathaoSecret && pathaoSecret === process.env.PATHAO_WEBHOOK_INTEGRATION_SECRET?.trim();
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Courier keys live on the server and can&apos;t be seen or changed here. This page only reports what is set up;
        opening it never contacts a courier.
      </p>
      <Card title="Steadfast">
        <Facts
          items={[
            ["API keys", yes(d.apiKeySet && d.secretKeySet, "Added", "Missing")],
            [
              "Key format",
              problems.length ? (
                <Badge tone="bad">{problems.join(", ")}</Badge>
              ) : (
                <Badge tone="good">Looks right</Badge>
              ),
            ],
            ["Server address", d.customBaseUrl ? "Custom" : "Official Steadfast address"],
            ["Delivery update token (webhook)", yes(d.webhookTokenSet, "Added", "Missing")],
            ...activity(sf),
          ]}
        />
      </Card>
      <Card title="Pathao">
        <Facts
          items={[
            ["API credentials", yes(pathaoConfigured(), "Added", `Missing: ${pathaoMissing().join(", ")}`)],
            ["Server", process.env.PATHAO_SANDBOX === "true" ? "Test server (sandbox)" : "Live server"],
            [
              "Delivery update secret (webhook)",
              sameSecret ? (
                <Badge tone="bad">
                  Same as the integration secret, which Pathao&apos;s check shows to anyone. Use a different one.
                </Badge>
              ) : (
                yes(!!pathaoSecret, "Added", "Missing")
              ),
            ],
            ...activity(pt),
          ]}
        />
      </Card>
      <Card title="RedX">
        <p className="text-sm text-muted-foreground">
          Not built. Orders can&apos;t be booked with RedX from this admin.
        </p>
      </Card>
      <p>
        <More href="/admin/suppliers?tab=couriers">Test a connection and manage couriers</More>
      </p>
    </>
  );
}

export function NotificationsPanel({ rows, readOnly }: PanelProps) {
  const off = <Badge tone="neutral">Not available yet</Badge>;
  const brand = mergeBrand(valueOf<Partial<Brand> | null>(rows, "brand", null));
  return (
    <>
      <Card
        title="Order messages to customers"
        hint="Staff open these from the order page in WhatsApp or SMS on their own phone or computer, and press Send there. The shop doesn't send them by itself, and nothing is charged."
      >
        <CustomerMessagesForm
          settings={parseMessages(valueOf(rows, MESSAGES_KEY, null))}
          versions={versionsOf(rows, MESSAGES_KEY)}
          readOnly={readOnly}
          sample={{
            name: "রহিম উদ্দিন",
            number: "#10001",
            total: "৳1,250",
            due: "৳1,250",
            courier: "Steadfast",
            tracking_code: "ABC123",
            tracking_url: trackingUrl("10001"),
            brand: brand.name,
            phone: brand.contact.phone || "01XXXXXXXXX",
          }}
        />
      </Card>
      <Card
        title="Messages the shop sends"
        hint="Shown honestly: a switch appears here only once the message can really be sent."
      >
        <Facts
          items={[
            [
              "Order confirmation on the thank-you page",
              <Badge key="a" tone="good">
                Working
              </Badge>,
            ],
            [
              "Live order status on the tracking page",
              <Badge key="b" tone="good">
                Working
              </Badge>,
            ],
            [
              "Order messages by WhatsApp or SMS, sent by staff",
              <Badge key="c" tone="good">
                Working
              </Badge>,
            ],
            ["Automatic SMS or email to customers", off],
            ["New order, low stock and daily report emails to staff", off],
          ]}
        />
        <p className="mt-3 text-sm text-muted-foreground">
          Automatic SMS and email need an account with a sending service, which usually costs money. Nothing is sent by
          itself, and nothing is charged, until you choose one.
        </p>
      </Card>
      <Card title="Where to look meanwhile">
        <ul className="space-y-2">
          <li>
            <More href="/admin/orders">New orders</More>
          </li>
          <li>
            <More href="/admin/incomplete-orders">Incomplete orders</More>
          </li>
          <li>
            <More href="/admin/inventory">Low stock</More>
          </li>
        </ul>
      </Card>
    </>
  );
}

const window_ = (s: number) =>
  s >= 3600 ? `${s / 3600} hour${s > 3600 ? "s" : ""}` : s >= 60 ? `${s / 60} minutes` : `${s} seconds`;

/** Staff sign-ins of the last day, refused ones counted, so a password-guessing attack shows up here. */
async function signIns() {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("audit_logs")
    .select("id, new_data, created_at")
    .eq("table_name", SIGN_IN_LOG)
    .gte("created_at", new Date(currentTimeMs() - 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(500);
  const rows = (data ?? []) as { id: number; new_data: { name: string; outcome: string }; created_at: string }[];
  const refused = rows.filter((r) => r.new_data.outcome !== "signed in");
  return { failed: !!error, good: rows.length - refused.length, refused };
}

export async function SecurityPanel({ ctx }: PanelProps) {
  const db = await createSupabaseServerClient();
  const audit = can(ctx, "audit.read")
    ? await db
        .from("audit_logs")
        .select("id, action, record_id, new_data, old_data, created_at")
        .in("table_name", ["settings", "staff_members", "role_permissions"])
        .order("created_at", { ascending: false })
        .limit(10)
    : null;
  const recent = can(ctx, "audit.read") ? await signIns() : null;
  const what = { INSERT: "added", UPDATE: "changed", DELETE: "deleted" } as Record<string, string>;
  return (
    <>
      <Card title="Staff and roles">
        <Facts
          items={[
            ["Signed in as", ctx.email ?? "Unknown"],
            ["Your role", ctx.role.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())],
          ]}
        />
        {can(ctx, "staff.manage") ? (
          <p className="mt-3">
            <More href="/admin/staff">Manage staff and roles</More>
          </p>
        ) : null}
      </Card>
      <Card
        title="Your session"
        hint="Use this if you signed in on a shared computer or lost a phone. This browser stays signed in."
      >
        <QuickAction
          kind="signOut"
          label="Sign out my other devices"
          question="Sign out every other browser and phone that uses your account?"
        />
      </Card>
      {recent ? (
        <Card
          title="Staff sign-ins, last 24 hours"
          hint="Many refused attempts can mean someone is guessing passwords."
        >
          {recent.failed ? (
            <p className="text-sm text-muted-foreground">Couldn&apos;t load the log.</p>
          ) : (
            <Facts
              items={[
                ["Signed in", String(recent.good)],
                [
                  "Refused",
                  recent.refused.length ? (
                    <Badge tone="bad">{recent.refused.length}</Badge>
                  ) : (
                    <Badge tone="good">0</Badge>
                  ),
                ],
                ...recent.refused
                  .slice(0, 5)
                  .map((r): [string, React.ReactNode] => [
                    `${dhaka(r.created_at)} (#${r.id})`,
                    `${r.new_data.name}: ${r.new_data.outcome}`,
                  ]),
              ]}
            />
          )}
          <p className="mt-3">
            <More href={`/admin/audit?table=${SIGN_IN_LOG}`}>See all sign-ins</More>
          </p>
        </Card>
      ) : null}
      <Card
        title="Limits against misuse"
        hint="Fixed limits in force now. Network limits are high because many mobile customers share one address."
      >
        <Facts items={Object.values(LIMITS).map((l) => [l.label, `${l.max} in ${window_(l.seconds)}`])} />
      </Card>
      {audit ? (
        <Card title="Recent changes to settings and staff">
          {audit.data?.length ? (
            <Facts
              items={audit.data.map((r) => {
                const row = (r.new_data ?? r.old_data) as { key?: string } | null;
                return [`${dhaka(r.created_at)} (#${r.id})`, `${row?.key ?? "Staff access"} ${what[r.action] ?? ""}`];
              })}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {audit.error ? "Couldn't load the log." : "No changes yet."}
            </p>
          )}
          <p className="mt-3">
            <More href="/admin/audit">Open the full audit log</More>
          </p>
        </Card>
      ) : null}
    </>
  );
}

/** Times one small read. Kept out of any cache so the number is from this visit. */
async function health() {
  const db = await createSupabaseServerClient();
  const start = performance.now();
  const { error } = await db.from("settings").select("key").limit(1);
  const ms = Math.round(performance.now() - start);
  const storage = await db.storage.from("site-media").list("", { limit: 1 });
  return { db: !error, ms, storage: !storage.error };
}

const PROBLEM_KIND: Record<string, string> = {
  page: "Page",
  order: "Orders",
  courier: "Courier",
  fraud_check: "Delivery check",
  webhook: "Courier update",
  media: "Pictures",
};

type Problem = {
  id: number;
  kind: string;
  place: string;
  message: string;
  reference: string | null;
  times: number;
  last_at: string;
};

/** The latest problems the server noted. Null when the list isn't in the database yet. */
async function problems(): Promise<Problem[] | null> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("problem_log")
    .select("id, kind, place, message, reference, times, last_at")
    .order("last_at", { ascending: false })
    .limit(20);
  return error ? null : (data as Problem[]);
}

function ProblemsCard({ list }: { list: Problem[] | null }) {
  return (
    <Card
      title="Problems in the last 30 days"
      hint="Pages that failed, orders that couldn't be saved, and couriers or delivery checks that didn't answer. No customer details are kept here."
    >
      {list === null ? (
        <p className="text-sm">
          This list starts after the next database update. Until then, errors are only in the Vercel project under Logs.
        </p>
      ) : list.length === 0 ? (
        <p className="text-sm">
          <Badge tone="good">Nothing noted</Badge>
        </p>
      ) : (
        <ul className="divide-y text-sm">
          {list.map((p) => (
            <li key={p.id} className="space-y-0.5 py-2.5 first:pt-0 last:pb-0">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium">
                  {PROBLEM_KIND[p.kind] ?? p.kind}: {p.place}
                </span>
                {p.times > 1 ? <Badge tone="neutral">{`${p.times} times`}</Badge> : null}
                <span className="text-xs text-muted-foreground">{dhaka(p.last_at)}</span>
              </p>
              <p className="break-words text-muted-foreground">
                {p.message}
                {p.reference ? ` (code ${p.reference})` : null}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Nobody is messaged when an error happens. A free uptime service can watch <code>/api/health</code> and email you
        when the shop stops answering.
      </p>
    </Card>
  );
}

/** Files left behind by pictures that were uploaded and never saved, or replaced before deleting files worked. */
function UnusedPictures({ list }: { list: LeftOver[] }) {
  const size = (list.reduce((sum, f) => sum + f.bytes, 0) / 1024 / 1024).toFixed(1);
  const many = countOf(list.length, "picture");
  return (
    <div className="mt-3 space-y-3 border-t pt-3">
      <p className="text-sm">
        {many} in the storage ({size} MB) {list.length === 1 ? "is" : "are"} not used anywhere in the shop.
      </p>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-primary">Look at them first</summary>
        <ul className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-8">
          {list.map((f) => (
            <li key={f.path} className="aspect-square overflow-hidden rounded border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- the stored file itself, seen once by staff */}
              <img src={mediaUrl(f.path, f.bucket) ?? ""} alt="" loading="lazy" className="size-full object-contain" />
            </li>
          ))}
        </ul>
      </details>
      <QuickAction
        kind="cleanPictures"
        label={`Delete ${list.length === 1 ? "it" : `these ${many}`}`}
        question={`Delete ${many} for good? If an advert or another website shows one of them by its address, it disappears there too.`}
      />
    </div>
  );
}

export async function PerformancePanel({ readOnly, ctx }: PanelProps) {
  const [h, list, unused] = await Promise.all([
    health(),
    can(ctx, "audit.read") ? problems() : null,
    readOnly ? null : leftOverPictures(),
  ]);
  return (
    <>
      <Card title="System health" hint="Checked just now, when you opened this page.">
        <Facts
          items={[
            [
              "Database",
              h.db ? (
                <Badge tone="good">{`Working, answered in ${h.ms} ms`}</Badge>
              ) : (
                <Badge tone="bad">Not answering</Badge>
              ),
            ],
            ["Picture storage", yes(h.storage, "Working", "Not answering")],
          ]}
        />
      </Card>
      <Card
        title="Saved page copies"
        hint="Storefront pages are kept ready so they open fast. Changes made in this admin refresh them at once."
      >
        {readOnly ? null : <QuickAction kind="refresh" label="Refresh the storefront now" />}
        <p className="mt-3 text-xs text-muted-foreground">
          Only needed if something was changed directly in the database. The first visit to each page is a little slower
          afterwards.
        </p>
      </Card>
      <Card title="Pictures">
        <Facts
          items={[
            ["Formats sent to visitors", "AVIF or WebP, resized for each screen"],
            ["Largest upload", `${MAX_IMAGE_BYTES / 1024 / 1024} MB, larger photos are made smaller before sending`],
            ...(unused?.length === 0 ? [["Unused files", "None"] as [string, string]] : []),
          ]}
        />
        {unused?.length ? <UnusedPictures list={unused} /> : null}
      </Card>
      {can(ctx, "audit.read") ? <ProblemsCard list={list} /> : null}
    </>
  );
}

export function BackupPanel({ rows, readOnly, ctx }: PanelProps) {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
  return (
    <>
      <Card
        title="Pause new orders"
        hint="For stock counts, holidays or repairs. Only a Super Admin can change this, and it is recorded in the audit log."
      >
        <StoreStatusForm
          value={parseStoreStatus(valueOf(rows, STORE_STATUS_KEY, null))}
          versions={versionsOf(rows, STORE_STATUS_KEY)}
          readOnly={readOnly || ctx.role !== "super_admin"}
        />
      </Card>
      <Card title="Backups">
        <p className="text-sm">
          The database is backed up by Supabase, not by this admin, so the last backup time can&apos;t be read here. See
          it in the Supabase dashboard under Database, then Backups. Uploaded pictures are not part of database backups.
        </p>
        <p className="mt-2 text-sm">
          You can also keep a locked copy on your own computer, pictures included, with the shop&apos;s backup command.
          The steps, and how to test a restore, are in the guide BACKUP_AND_RECOVERY in the project&apos;s docs folder.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Restoring replaces live data, so it is never offered as a button here.
        </p>
      </Card>
      <Card title="Running version">
        <Facts
          items={[
            ["Version", sha ?? "Local copy"],
            ["Branch", process.env.VERCEL_GIT_COMMIT_REF ?? "Local copy"],
            ["Environment", process.env.VERCEL_ENV ?? "This computer"],
          ]}
        />
      </Card>
    </>
  );
}
