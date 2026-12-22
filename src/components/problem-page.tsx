"use client";

import { Button } from "@/components/ui/button";

/** What a visitor sees when something fails on our side. The code matches the entry in the server's problem list. */
export function ProblemPage({
  error,
  retry,
  home,
  homeLabel,
}: {
  error: unknown;
  retry: () => void;
  home: string;
  homeLabel: string;
}) {
  const code = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <div role="alert" className="mx-auto max-w-xl px-4 py-20 text-center sm:py-28">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">This page didn&apos;t load</h1>
      <p className="mt-3 text-muted-foreground">
        Something went wrong on our side. Nothing you entered was sent twice. Please try again in a moment.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button type="button" onClick={() => retry()}>
          Try again
        </Button>
        <Button asChild variant="outline">
          {/* A full load on purpose: it starts clean after a failure. */}
          <a href={home}>{homeLabel}</a>
        </Button>
      </div>
      {code ? <p className="mt-6 text-xs text-muted-foreground">Code: {code}</p> : null}
    </div>
  );
}
