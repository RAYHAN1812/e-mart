"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/** Stops and restarts the moving announcement around it. Not needed (or shown) when the visitor asked for less motion. */
export function TickerPause() {
  const [paused, setPaused] = useState(false);
  const Icon = paused ? Play : Pause;
  const button = useRef<HTMLButtonElement>(null);
  // The Tab key can reach the phone number while it is out of sight. Bring it into view, and put the bar back afterwards.
  useEffect(() => {
    const track = button.current?.closest("aside")?.querySelector(".announcement-track");
    const show = ({ target }: Event) => {
      const link = target as HTMLElement;
      if (link.matches(":focus-visible")) link.scrollIntoView({ block: "nearest", inline: "center" });
    };
    const back = () => track?.parentElement?.scrollTo(0, 0);
    track?.addEventListener("focusin", show);
    track?.addEventListener("focusout", back);
    return () => {
      track?.removeEventListener("focusin", show);
      track?.removeEventListener("focusout", back);
    };
  }, []);
  return (
    <button
      ref={button}
      type="button"
      aria-label={paused ? "Start the moving announcement" : "Stop the moving announcement"}
      onClick={(e) => {
        e.currentTarget.closest("aside")?.toggleAttribute("data-paused", !paused);
        setPaused(!paused);
      }}
      className="absolute inset-y-0 right-0 grid w-9 place-items-center bg-inherit -outline-offset-4 motion-reduce:hidden"
    >
      <Icon className="size-3.5 fill-current opacity-80" aria-hidden="true" />
    </button>
  );
}
