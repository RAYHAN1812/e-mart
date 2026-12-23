import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PhoneHistoryCard } from "@/components/admin/phone-history-card";
import { requirePermission } from "@/lib/auth/session";
import { getPhoneHistory, normalizePhone } from "@/lib/admin/phone-history";

export const metadata: Metadata = { title: "Customer history" };

export default function PhoneHistoryPage(props: PageProps<"/admin/phone-history">) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Customer history by phone</h1>
        <p className="text-sm text-muted-foreground">
          Past cancellations (with reasons) and order outcomes. Internal only.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/admin/phone-history">["searchParams"] }) {
  await requirePermission("orders.read");
  const raw = (await searchParams).phone;
  const q = typeof raw === "string" ? raw : "";
  const phone = q ? normalizePhone(q) : null;
  return (
    <>
      <form key={q} className="flex gap-2">
        <input
          name="phone"
          defaultValue={q}
          inputMode="tel"
          placeholder="01XXXXXXXXX"
          aria-label="Phone number"
          className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
        />
        <button className="h-9 rounded-md bg-primary px-4 text-sm text-primary-foreground">Search</button>
      </form>
      {q && !phone ? (
        <p role="alert" className="text-sm text-destructive">
          Enter a valid 11-digit mobile number.
        </p>
      ) : null}
      {phone ? (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-2 font-medium">{phone}</h2>
          <PhoneHistoryCard h={await getPhoneHistory(phone)} />
        </section>
      ) : null}
    </>
  );
}
