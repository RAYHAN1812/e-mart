"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { tryAction } from "@/lib/try-action";
import { syncPendingShipments, type SyncState } from "./actions";

export function SyncPendingButton() {
  const [state, setState] = useState<SyncState>({});
  const [pending, start] = useTransition();
  return (
    <div className="space-y-1.5 text-sm">
      <Button
        type="button"
        size="sm"
        disabled={pending}
        onClick={() => start(async () => setState(await tryAction(syncPendingShipments())))}
      >
        {pending ? "Syncing…" : "Sync pending orders"}
      </Button>
      {state.error ? (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-success">
          {state.ok}
        </p>
      ) : null}
    </div>
  );
}
