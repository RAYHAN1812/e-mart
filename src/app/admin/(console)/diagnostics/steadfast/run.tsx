"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { runSteadfastCreateProbe, runSteadfastDiagnostic, type DiagState } from "./actions";

export function RunDiagnostic() {
  const [state, action, pending] = useActionState(
    async (_: DiagState, fd: FormData): Promise<DiagState> =>
      fd.get("which") === "post" ? runSteadfastCreateProbe() : runSteadfastDiagnostic(),
    {},
  );
  return (
    <form action={action} className="space-y-3">
      <Button type="submit" disabled={pending}>
        {pending ? "Checking…" : "Run GET /get_balance"}
      </Button>
      <Button type="submit" name="which" value="post" variant="outline" disabled={pending} className="ml-2">
        Probe POST /create_order (invalid data, no booking)
      </Button>
      {state.environment ? (
        <dl className="grid max-w-md grid-cols-2 gap-1 text-sm">
          <dt>Environment</dt>
          <dd>{state.environment}</dd>
          <dt>API key variable present</dt>
          <dd>{String(state.hasApiKey)}</dd>
          <dt>Secret key variable present</dt>
          <dd>{String(state.hasSecretKey)}</dd>
          <dt>HTTP status</dt>
          <dd>{state.status ?? "none"}</dd>
          <dt>Response</dt>
          <dd className="break-all">{state.body ?? "none"}</dd>
        </dl>
      ) : null}
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
    </form>
  );
}
