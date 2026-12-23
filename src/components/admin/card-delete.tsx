"use client";
import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { ConfirmButton } from "./confirm-button";

/** The Delete button in the top right corner of a card. It always asks first. */
export function CardDelete({
  name,
  question = "Delete this?",
  onDelete,
  disabled,
}: {
  /** What is deleted, for screen readers: “pack 2”. */
  name: string;
  question?: string;
  onDelete: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="ml-auto flex max-w-60 shrink-0 justify-end max-sm:group-has-[[role=alertdialog]]/head:max-w-none max-sm:group-has-[[role=alertdialog]]/head:basis-full">
      <ConfirmButton
        variant="outline"
        className="h-8 text-destructive"
        aria-label={`Delete ${name}`}
        question={question}
        yes="Delete"
        disabled={disabled}
        onYes={onDelete}
      >
        <Trash2 className="mr-1 size-3.5" aria-hidden /> Delete
      </ConfirmButton>
    </div>
  );
}

/** Top row of a card: its name and controls on the left, Delete on the right, also on a phone. */
export function CardHead({ children, ...remove }: { children: ReactNode } & Parameters<typeof CardDelete>[0]) {
  return (
    <div className="group/head flex items-start gap-2 max-sm:has-[[role=alertdialog]]:flex-wrap">
      <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-medium">{children}</div>
      <CardDelete {...remove} />
    </div>
  );
}
