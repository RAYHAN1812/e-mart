"use client";
import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/utils";

export type FormState = { ok?: string; error?: string; n?: number };

/** A form bound to a server action that shows the action's success or error message. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children: ReactNode | ((pending: boolean) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (s, f) => {
    const r = await action(s, f);
    return { ...r, n: (s.n ?? 0) + 1 };
  }, {});
  return (
    <form
      action={formAction}
      className={cn("space-y-3", className)}
      key={resetOnSuccess && state.ok ? state.n : undefined}
    >
      {typeof children === "function" ? children(pending) : children}
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-sm text-success">
          {state.ok}
        </p>
      ) : null}
    </form>
  );
}

export const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
export const submitBtn =
  "inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50";

/** Submit button that disables itself while its form is sending. Usable from server components. */
export function SubmitButton({
  children,
  pendingText,
  className,
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(submitBtn, className)}>
      {pending && pendingText ? pendingText : children}
    </button>
  );
}
