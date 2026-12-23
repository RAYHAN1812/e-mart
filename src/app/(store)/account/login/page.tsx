import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthPanel } from "../auth-forms";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/account/login">) {
  return (
    <div className="mx-auto grid max-w-md gap-6 px-4 py-12">
      <div>
        <h1 className="font-display text-3xl font-medium">Your account</h1>
        <p className="mt-1 text-muted-foreground">
          Track orders, save addresses and check out faster. You can also order as a guest.
        </p>
      </div>
      <Suspense fallback={<AuthPanel />}>
        <Panel searchParams={searchParams} />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        Ordered as a guest?{" "}
        <Link href="/track-order" className="text-primary underline underline-offset-2">
          Track your order
        </Link>
      </p>
    </div>
  );
}

async function Panel({ searchParams }: Pick<PageProps<"/account/login">, "searchParams">) {
  const sp = await searchParams;
  return <AuthPanel next={typeof sp.next === "string" ? sp.next : undefined} linkError={sp.error === "link"} />;
}
