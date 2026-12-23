"use client";
import { useLayoutEffect, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";

/** A button that asks before it acts. The question takes the button's place, so it can't cover anything on a phone. */
export function ConfirmButton({
  question,
  yes,
  no = "Cancel",
  onYes,
  ...button
}: { question: string; yes: string; no?: string; onYes: () => void } & Omit<ComponentProps<typeof Button>, "onClick">) {
  const [asking, setAsking] = useState(false);
  /** Whether it was asked before, so the focus comes back to the button. */
  const [asked, setAsked] = useState(false);
  // The page stays in memory after leaving it: no open question on return.
  useLayoutEffect(() => () => setAsking(false), []);
  const close = () => {
    setAsking(false);
    setAsked(true);
  };
  if (!asking || button.disabled)
    return <Button type="button" size="sm" autoFocus={asked} {...button} onClick={() => setAsking(true)} />;
  return (
    <div
      role="alertdialog"
      aria-label={question}
      onKeyDown={(e) => e.key === "Escape" && close()}
      // Only the button that does it is red, whatever colour the button before it had.
      className="flex flex-wrap items-center gap-2 text-sm text-foreground"
    >
      <span>{question}</span>
      <Button
        type="button"
        size="sm"
        variant={button.variant === "default" ? "default" : "destructive"}
        onClick={() => {
          setAsking(false);
          onYes();
        }}
      >
        {yes}
      </Button>
      <Button type="button" size="sm" variant="outline" autoFocus onClick={close}>
        {no}
      </Button>
    </div>
  );
}
