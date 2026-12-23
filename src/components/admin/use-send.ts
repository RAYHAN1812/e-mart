"use client";
import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { tryAction } from "@/lib/try-action";
import { stillUploading, WAIT_FOR_PICTURE } from "./picture-field";

export type FormState = { ok?: string; error?: string };

/**
 * Sends a form to an action of the server: once, however often the button is pressed, and without losing what was typed
 * when something is wrong or the connection is gone. Spread `form` on the `<form>`.
 */
export function useSend<S extends FormState>(
  action: (state: S, form: FormData) => Promise<S>,
  { onOk, empty = false }: { onOk?: (answer: S) => void; /** Empties the form once it worked. */ empty?: boolean } = {},
) {
  const [state, setState] = useState<S>({} as S);
  const [pending, start] = useTransition();
  const sent = useRef(false);
  // The page stays in memory after leaving it: no old message on return.
  useLayoutEffect(() => () => setState({} as S), []);

  const send = (data: FormData, element?: HTMLFormElement) => {
    if (sent.current) return;
    sent.current = true;
    setState({} as S);
    start(async () => {
      try {
        const answer = (await tryAction(action({} as S, data))) as S;
        setState(answer);
        if (answer.error) return;
        if (empty) element?.reset();
        onOk?.(answer);
      } finally {
        sent.current = false;
      }
    });
  };
  return {
    state,
    pending,
    form: {
      "aria-busy": pending,
      // Only for a press before the page is ready: without it the browser would put the fields into the address.
      action: (data: FormData) => send(data),
      // Everything else goes this way, because React empties the form after every `action`, also after an error.
      onSubmit: (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (stillUploading(form)) return setState({ error: WAIT_FOR_PICTURE } as S);
        send(new FormData(form, (e.nativeEvent as SubmitEvent).submitter), form);
      },
    },
  };
}
