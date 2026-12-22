import { startTransition, type FormEvent } from "react";

/**
 * onSubmit for admin forms that stay on screen after saving. With `<form action>` React resets the form when the action
 * ends, which puts every <select> back to the choice the page loaded with, although the new one was saved.
 */
export function keepValues(action: (f: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => action(data));
  };
}
