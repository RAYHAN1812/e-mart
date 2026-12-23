"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { tryAction } from "@/lib/try-action";
import { deleteDraft } from "./actions";

/** Opens the entry (named for what staff will do there) and Delete, which asks first, for one incomplete order. */
export function RowActions({ id, canWrite, status }: { id: string; canWrite: boolean; status: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={`/admin/incomplete-orders/${id}`}
        className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
      >
        {!canWrite ? "View" : status === "held" ? "Review" : status === "open" ? "Convert" : "View"}
      </Link>
      {canWrite ? (
        confirming ? (
          <span className="flex items-center gap-1.5 text-xs">
            Delete for good?
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError("");
                  const r = await tryAction(deleteDraft(id));
                  if (r.error) setError(r.error);
                  else router.refresh();
                })
              }
            >
              {pending ? "Deleting…" : "Yes, delete"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              No
            </Button>
          </span>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive"
            onClick={() => setConfirming(true)}
          >
            Delete
          </Button>
        )
      ) : null}
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}
