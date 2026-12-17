import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePermission } from "@/lib/auth/session";
import { RunDiagnostic } from "./run";

export const metadata: Metadata = { title: "Steadfast check" };

async function Gate() {
  await requirePermission("staff.manage");
  return <RunDiagnostic />;
}

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Steadfast check (temporary)</h1>
      <p className="text-sm text-muted-foreground">
        Sends one read-only balance request from this server. No booking is made and no key is shown.
      </p>
      <Suspense fallback={null}>
        <Gate />
      </Suspense>
    </div>
  );
}
