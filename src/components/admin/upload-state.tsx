"use client";
import { Button } from "@/components/ui/button";
import type { UploadStep } from "@/lib/photo-upload";

const words = (step: UploadStep | null) =>
  step === null
    ? "Waiting…"
    : step === "preparing"
      ? "Preparing…"
      : step === "checking"
        ? "Checking…"
        : `Uploading ${step}%`;

/** How far one picture is on its way to the shop, or why it failed and what to do about it. */
export function UploadState({
  name,
  step,
  error,
  onRetry,
  onDismiss,
}: {
  name: string;
  step: UploadStep | null;
  error?: string;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  return error ? (
    <div role="alert" className="min-w-0 flex-1 space-y-2">
      <p className="truncate font-medium">{name}</p>
      <p className="text-destructive">{error}</p>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </div>
  ) : (
    <div className="min-w-0 flex-1 space-y-1.5">
      <p className="truncate">{name}</p>
      <progress
        max={100}
        value={typeof step === "number" ? step : step === "checking" ? 100 : 0}
        aria-label={`Upload of ${name}`}
        className="h-1.5 w-full accent-primary"
      />
      <p className="text-xs text-muted-foreground">{words(step)}</p>
    </div>
  );
}
