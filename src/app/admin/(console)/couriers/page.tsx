import type { Metadata } from "next";
import { Suspense } from "react";
import { CourierManagement } from "@/components/admin/courier-management";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Couriers" };

export default function CouriersPage({ searchParams }: PageProps<"/admin/couriers">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Courier Management</h1>
        <p className="text-sm text-muted-foreground">
          Manage Steadfast and Pathao shipments, track live status updates, and book confirmed orders.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/admin/couriers">, "searchParams">) {
  const ctx = await requirePermission("orders.read");
  const sp = await searchParams;
  return <CourierManagement searchParams={sp} basePath="/admin/couriers" canWrite={can(ctx, "orders.write")} />;
}
