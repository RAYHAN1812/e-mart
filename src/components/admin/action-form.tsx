"use client";
import { Loader2 } from "lucide-react";
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/utils";
import { useSend, type FormState } from "./use-send";

export type { FormState } from "./use-send";
export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;

const Sending = createContext(false);

/**
 * A form for one action of the server. It is sent once however often the button is pressed, keeps what was typed when
 * something is wrong or the connection is gone, and says how it ended.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
}: {
  action: FormAction;
  children: ReactNode | ((pending: boolean) => ReactNode);
  className?: string;
  /** Empties the form once it worked, for forms that add something. */
  resetOnSuccess?: boolean;
}) {
  const [round, setRound] = useState(0);
  const { state, pending, form } = useSend(action, {
    onOk: () => resetOnSuccess && setRound((n) => n + 1),
  });
  return (
    <form key={round} {...form} className={cn("space-y-3", className)}>
      <Sending value={pending}>{typeof children === "function" ? children(pending) : children}</Sending>
      <Answer state={state} />
    </form>
  );
}

/** How it ended. */
export function Answer({ state, className }: { state: FormState; className?: string }) {
  if (state.error)
    return (
      <p role="alert" className={cn("text-sm text-destructive", className)}>
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className={cn("text-sm text-success", className)}>
        {state.ok}
      </p>
    );
  return null;
}

export const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
export const submitBtn =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50";

/** Submit button that turns off and shows that something is happening while its form is sent. */
export function SubmitButton({
  children,
  pendingText,
  className = submitBtn,
  ...button
}: {
  children: ReactNode;
  pendingText?: string;
  /** Classes instead of those of the main button. */
  className?: string;
} & Pick<ComponentProps<"button">, "name" | "value">) {
  const inForm = useContext(Sending);
  const { pending } = useFormStatus();
  const busy = inForm || pending;
  return (
    <button {...button} type="submit" disabled={busy} className={cn("disabled:opacity-50", className)}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      {busy && pendingText ? pendingText : children}
    </button>
  );
}
