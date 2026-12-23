"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { tryAction } from "@/lib/try-action";
import { deleteUnusedPictures, refreshStorefront, signOutOtherDevices, type SettingsState } from "./actions";
import { checkTagManager } from "./tracking-actions";

const ACTIONS = {
  refresh: refreshStorefront,
  signOut: signOutOtherDevices,
  checkTag: checkTagManager,
  cleanPictures: deleteUnusedPictures,
};

/** A single button that does one thing and says how it went. */
export function QuickAction({
  kind,
  label,
  question,
}: {
  kind: keyof typeof ACTIONS;
  label: string;
  question?: string;
}) {
  const [s, run, pending] = useActionState((): Promise<SettingsState> => tryAction(ACTIONS[kind]()), {});
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (question && !window.confirm(question)) e.preventDefault();
      }}
      className="flex flex-wrap items-center gap-3"
    >
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Working…" : label}
      </Button>
      {s.error ? (
        <span role="alert" className="text-sm text-destructive">
          {s.error}
        </span>
      ) : s.ok ? (
        <span role="status" className="text-sm text-success">
          {s.ok}
        </span>
      ) : null}
    </form>
  );
}
