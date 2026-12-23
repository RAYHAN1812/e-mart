"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { bnDateTime } from "@/lib/bn";

export type LandingVersion = {
  id: number;
  version: number;
  action: "first" | "published" | "restored" | "unpublished";
  restored_from: number | null;
  created_at: string;
  by: string | null;
  title: string;
};

const what = (v: LandingVersion) =>
  ({
    first: "Page before the first publish here",
    published: "Published",
    restored: `Version ${v.restored_from} put back online`,
    unpublished: "Taken offline",
  })[v.action];

/** Every publish of the page, newest first, with the way back to it. */
export function LandingHistory({
  versions,
  liveVersion,
  busy,
  canWrite,
  onRestore,
}: {
  versions: LandingVersion[];
  /** The version visitors see now; null when the page is offline. */
  liveVersion: number | null;
  busy: boolean;
  canWrite: boolean;
  onRestore: (v: LandingVersion, mode: "live" | "editor") => void;
}) {
  const [all, setAll] = useState(false);
  if (!versions.length)
    return <p className="text-xs text-muted-foreground">Nothing published yet. Each publish is kept here.</p>;
  return (
    <div className="space-y-2">
      <ol className="divide-y rounded-lg border">
        {(all ? versions : versions.slice(0, 5)).map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                Version {v.version}: {what(v)}
                {v.version === liveVersion ? (
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Online now
                  </span>
                ) : null}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {bnDateTime(v.created_at)}
                {v.by ? ` by ${v.by}` : ""} • {v.title}
              </p>
            </div>
            {canWrite && v.version !== liveVersion ? (
              <>
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onRestore(v, "editor")}>
                  Open in editor
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onRestore(v, "live")}>
                  Put back online
                </Button>
              </>
            ) : null}
          </li>
        ))}
      </ol>
      {versions.length > 5 ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${versions.length}`}
        </Button>
      ) : null}
    </div>
  );
}
