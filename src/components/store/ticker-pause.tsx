"use client";
import { useState } from "react";
import { Pause, Play } from "lucide-react";

/** Stops and restarts the moving announcement around it. Not needed (or shown) when the visitor asked for less motion. */
export function TickerPause() {
  const [paused, setPaused] = useState(false);
  const Icon = paused ? Play : Pause;
  return (
    <button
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
