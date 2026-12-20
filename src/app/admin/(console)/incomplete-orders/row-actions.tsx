"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteDraft } from "./actions";

/** Convert (opens the existing completion page) and Delete (asks first) for one incomplete order. */
export function RowActions({ id, canWrite, converted }: { id: string; canWrite: boolean; converted: boolean }) {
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
        {converted ? "View" : "Convert"}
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
                  const r = await deleteDraft(id);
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
