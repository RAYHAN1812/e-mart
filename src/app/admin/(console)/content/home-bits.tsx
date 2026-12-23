"use client";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { cloneElement, useId, type ReactElement, type ReactNode } from "react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import type { useReorder } from "@/lib/use-reorder";
import { cn } from "@/lib/utils";

export const field = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm";
const icon =
  "grid size-9 shrink-0 place-items-center rounded-md border hover:bg-secondary disabled:pointer-events-none disabled:opacity-30";

/** A named field. The hint is its description, not a part of its name. */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactElement<{ "aria-describedby"?: string }>;
}) {
  const id = useId();
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <label className="grid gap-1">
        <span className="font-medium">{label}</span>
        {hint ? cloneElement(children, { "aria-describedby": id }) : children}
      </label>
      {hint ? (
        <p id={id} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** One banner or section of the list: what it is, whether it shows, its place, and its fields when opened. */
export function HomeRow({
  id,
  index,
  count,
  name,
  picture,
  badge,
  shown,
  open,
  problem,
  removeQuestion,
  reorder,
  onShow,
  onMove,
  onOpen,
  onRemove,
  children,
}: {
  id: string;
  index: number;
  count: number;
  name: string;
  picture?: string | null;
  badge?: ReactNode;
  shown: boolean;
  open: boolean;
  problem?: string;
  removeQuestion: string;
  reorder: ReturnType<typeof useReorder>;
  onShow: (on: boolean) => void;
  onMove: (to: number) => void;
  onOpen: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const { drag } = reorder;
  return (
    <li
      id={`home-${id}`}
      {...reorder.item(index)}
      className={cn(
        "scroll-mt-40 rounded-md border bg-card text-sm",
        problem && "border-destructive",
        drag?.from === index && "shadow-lg",
        drag && drag.to === index && drag.from !== index && "border-primary ring-2 ring-primary",
      )}
    >
      <div className="flex items-start gap-2 p-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <button
            type="button"
            {...reorder.handle(index)}
            className={cn(icon, "cursor-grab active:cursor-grabbing")}
            disabled={count < 2}
            aria-label={`Drag ${name} to another place`}
            title="Drag to another place"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- shows the stored file itself, before it is published
            <img
              src={picture}
              alt=""
              draggable={false}
              className="h-9 w-16 shrink-0 rounded border bg-white object-cover"
            />
          ) : null}
          <div className="flex min-w-0 flex-1 basis-40 flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("min-w-0 truncate font-medium", !shown && "text-muted-foreground")}>{name}</span>
            {badge}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex h-9 items-center gap-1.5 px-1">
              <input
                type="checkbox"
                checked={shown}
                onChange={(e) => onShow(e.target.checked)}
                aria-label={`Show ${name}`}
                className="size-4 accent-primary"
              />
              Show
            </label>
            <button
              type="button"
              className={icon}
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
              aria-label={`Move ${name} up`}
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={icon}
              disabled={index === count - 1}
              onClick={() => onMove(index + 1)}
              aria-label={`Move ${name} down`}
            >
              <ArrowDown className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpen}
              aria-expanded={open}
              aria-label={`${open ? "Close" : "Edit"} ${name}`}
              className="h-9 rounded-md border px-3 font-medium hover:bg-secondary"
            >
              {open ? "Close" : "Edit"}
            </button>
          </div>
        </div>
        <div className="flex max-w-60 shrink-0 justify-end">
          <ConfirmButton
            variant="outline"
            className="h-9 px-2.5 text-destructive"
            aria-label={`Delete ${name}`}
            question={removeQuestion}
            yes="Delete"
            onYes={onRemove}
          >
            <Trash2 aria-hidden="true" /> Delete
          </ConfirmButton>
        </div>
      </div>
      {problem ? (
        <p role="alert" className="px-3 pb-2 text-destructive">
          {problem}
        </p>
      ) : null}
      {/* Kept while closed, so an upload goes on. */}
      <div hidden={!open} className="border-t p-3">
        {children}
      </div>
    </li>
  );
}
