"use client";
import { Loader2 } from "lucide-react";
import { useLayoutEffect, useState, useTransition, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { showToast } from "@/lib/stores/toast";
import { tryAction } from "@/lib/try-action";
import { cn } from "@/lib/utils";
import type { FormAction, FormState } from "./action-form";
import { ConfirmButton } from "./confirm-button";

/**
 * A button for one action of the server. It asks first when there is a `question`, can't be pressed twice, and says what
 * went wrong beside it. A success is announced in the corner of the screen, because the row it was in may be gone.
 */
export function ActionButton({
  action,
  fields,
  question,
  yes,
  no,
  className,
  children,
  ...button
}: {
  action: FormAction;
  /** What the action gets, as if these were the fields of a form. */
  fields: Record<string, string>;
  question?: string;
  yes?: string;
  no?: string;
} & Omit<ComponentProps<typeof Button>, "action" | "onClick" | "type" | "asChild">) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  // The page stays in memory after leaving it: no old message on return.
  useLayoutEffect(() => () => setError(""), []);
  const run = () => {
    setError("");
    start(async () => {
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.set(name, value);
      const answer: FormState = await tryAction(action({}, form));
      if (answer.error) setError(answer.error);
      else if (answer.ok) showToast({ title: answer.ok }, 5000);
    });
  };
  const look = { size: "sm" as const, variant: "outline" as const, ...button, disabled: pending || button.disabled };
  const label = (
    <>
      {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </>
  );
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      {question ? (
        <ConfirmButton {...look} question={question} yes={yes ?? "Yes"} no={no} onYes={run}>
          {label}
        </ConfirmButton>
      ) : (
        <Button type="button" {...look} onClick={run}>
          {label}
        </Button>
      )}
      {error ? (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}
