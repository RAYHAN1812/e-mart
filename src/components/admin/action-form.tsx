"use client";
import { Loader2 } from "lucide-react";
import { createContext, useContext, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { tryAction } from "@/lib/try-action";
import { cn } from "@/lib/utils";
import { stillUploading, WAIT_FOR_PICTURE } from "./picture-field";

export type FormState = { ok?: string; error?: string };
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
  const [state, setState] = useState<FormState>({});
  const [pending, start] = useTransition();
  const [round, setRound] = useState(0);
  const sent = useRef(false);
  // The page stays in memory after leaving it: no old message on return.
  useLayoutEffect(() => () => setState({}), []);
  return (
    <form
      key={round}
      aria-busy={pending}
      className={cn("space-y-3", className)}
      // Not `action={…}`: React would then empty the form after every answer, also after an error.
      onSubmit={(e) => {
        e.preventDefault();
        if (sent.current) return;
        if (stillUploading(e.currentTarget)) return setState({ error: WAIT_FOR_PICTURE });
        const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        sent.current = true;
        setState({});
        start(async () => {
          const answer: FormState = await tryAction(action({}, form));
          sent.current = false;
          setState(answer);
          if (answer.ok && resetOnSuccess) setRound((n) => n + 1);
        });
      }}
    >
      <Sending value={pending}>{typeof children === "function" ? children(pending) : children}</Sending>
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
  "inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50";

/** Submit button that turns off and shows that something is happening while its form is sent. */
export function SubmitButton({
  children,
  pendingText,
  className,
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const inForm = useContext(Sending);
  const { pending } = useFormStatus();
  const busy = inForm || pending;
  return (
    <button type="submit" disabled={busy} className={cn(submitBtn, className)}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      {busy && pendingText ? pendingText : children}
    </button>
  );
}
