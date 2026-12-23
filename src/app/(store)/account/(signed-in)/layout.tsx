import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { signOut } from "../auth-actions";
import { AccountNav } from "./account-nav";

export const metadata: Metadata = { robots: { index: false } };

export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[200px_1fr]">
      <aside className="space-y-4">
        <h1 className="font-display text-2xl font-medium">My account</h1>
        <AccountNav />
        <form action={signOut} className="hidden md:block">
          <button type="submit" className="px-3 text-sm text-muted-foreground hover:text-foreground">
            Sign out
          </button>
        </form>
      </aside>
      <div>
        <Suspense
          fallback={
            <div className="min-h-dvh">
              <Skeleton className="h-64 rounded-xl" />
            </div>
          }
        >
          {children}
        </Suspense>
      </div>
    </div>
  );
}
