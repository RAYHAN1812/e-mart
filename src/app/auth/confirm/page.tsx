import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmSession } from "./confirm-session";

export const metadata: Metadata = { title: "Signing you in", robots: { index: false } };

export default function ConfirmPage() {
  return (
    <div className="mx-auto grid max-w-md gap-4 px-4 py-16 text-center">
      <p className="text-muted-foreground">Signing you in…</p>
      <Suspense>
        <ConfirmSession />
      </Suspense>
    </div>
  );
}
