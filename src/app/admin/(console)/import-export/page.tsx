import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { importPriceStock } from "./actions";

export const metadata: Metadata = { title: "Import / export" };

const link = "inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium hover:bg-muted";

export default function ImportExportPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">Import / export</h1>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Body />
      </Suspense>
    </div>
  );
}

async function Body() {
  const ctx = await requireStaff();
  return (
    <>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h2 className="font-medium">Export (CSV, opens in Excel)</h2>
        <div className="flex flex-wrap gap-2">
          {can(ctx, "products.read") ? (
            <a href="/admin/export/products" download className={link}>
              Products and stock
            </a>
          ) : null}
          {can(ctx, "orders.read") && can(ctx, "reports.read") ? (
            <a href="/admin/export/orders?range=90" download className={link}>
              Orders from the last 90 days
            </a>
          ) : null}
        </div>
        {can(ctx, "reports.read") ? (
          <p className="text-sm text-muted-foreground">
            For another period, or for sales, products and couriers, open{" "}
            <Link href="/admin/reports" className="font-medium text-primary hover:underline">
              Reports
            </Link>
            .
          </p>
        ) : null}
      </section>
      {can(ctx, "products.write") ? (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h2 className="font-medium">Import prices and stock</h2>
          <p className="text-sm text-muted-foreground">
            First line holds the column names: <code>sku,price,compare_at_price,stock</code>. Prices in taka. A blank
            cell leaves that value unchanged; compare_at_price 0 clears the old price. Stock is the total on hand, and
            every change is recorded in the stock history. You can edit the exported product file and upload it again.
          </p>
          <ActionForm action={importPriceStock}>
            <input
              type="file"
              name="file"
              aria-label="CSV file"
              accept=".csv,text/csv"
              className="block text-sm file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5"
            />
            <textarea
              name="text"
              rows={5}
              placeholder={"sku,price,compare_at_price,stock\nSM-CASE-01,350,450,40"}
              className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
              aria-label="Or paste CSV here"
            />
            <SubmitButton pendingText="Updating…">Import</SubmitButton>
          </ActionForm>
        </section>
      ) : null}
    </>
  );
}
