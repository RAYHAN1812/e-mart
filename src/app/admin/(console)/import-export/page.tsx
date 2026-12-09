import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { importPriceStock } from "./actions";

export const metadata: Metadata = { title: "ইমপোর্ট / এক্সপোর্ট" };

const link = "inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium hover:bg-muted";

export default function ImportExportPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">ইমপোর্ট / এক্সপোর্ট</h1>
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
        <h2 className="font-medium">এক্সপোর্ট (CSV, Excel-এ খোলা যায়)</h2>
        <div className="flex flex-wrap gap-2">
          {can(ctx, "products.read") ? (
            <a href="/admin/export/products" download className={link}>
              পণ্য ও স্টক
            </a>
          ) : null}
          {can(ctx, "orders.read") ? (
            <a href="/admin/export/orders" download className={link}>
              গত ৯০ দিনের অর্ডার
            </a>
          ) : null}
        </div>
      </section>
      {can(ctx, "products.write") ? (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h2 className="font-medium">দাম ও স্টক ইমপোর্ট</h2>
          <p className="text-sm text-muted-foreground">
            প্রথম লাইনে কলামের নাম: <code>sku,price,compare_at_price,stock</code>। দাম টাকায়। খালি ঘর হলে সেই মান বদলাবে
            না; compare_at_price 0 দিলে আগের দাম মুছে যাবে। স্টক হলো হাতে থাকা মোট সংখ্যা, প্রতিটি পরিবর্তন স্টক ইতিহাসে লেখা
            থাকবে। পণ্য এক্সপোর্ট করা ফাইলটিই সম্পাদনা করে আবার আপলোড করতে পারেন।
          </p>
          <ActionForm action={importPriceStock}>
            <input
              type="file"
              name="file"
              accept=".csv,text/csv"
              className="block text-sm file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5"
            />
            <textarea
              name="text"
              rows={5}
              placeholder={"sku,price,compare_at_price,stock\nSM-CASE-01,350,450,40"}
              className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
              aria-label="অথবা CSV এখানে পেস্ট করুন"
            />
            <SubmitButton pendingText="হালনাগাদ হচ্ছে…">ইমপোর্ট করুন</SubmitButton>
          </ActionForm>
        </section>
      ) : null}
    </>
  );
}
