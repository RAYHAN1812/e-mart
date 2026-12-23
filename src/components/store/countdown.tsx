"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { bnDigits, bnNum } from "@/lib/bn";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Live countdown. Each digit group rolls in when it changes. */
export function Countdown({ endsAt, tone = "sale" }: { endsAt: string; tone?: "sale" | "light" }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  // Until the browser's clock is known the same box stands there unseen, so nothing below it moves.
  const { d, h, m, s } = parts(now === null ? 0 : Date.parse(endsAt) - now);
  const pad = (n: number) => String(n).padStart(2, "0");
  const units = [
    ...(d > 0 ? [[d, "d", "days"] as const] : []),
    [h, "h", "hours"],
    [m, "m", "minutes"],
    [s, "s", "seconds"],
  ] as const;
  return (
    <p
      role="timer"
      aria-hidden={now === null || undefined}
      className={cn(
        "tabular flex items-center gap-1.5 text-sm",
        tone === "sale" ? "text-sale" : "text-white",
        now === null && "invisible",
      )}
      aria-label={`Ends in ${d ? `${bnNum(d)} days ` : ""}${bnNum(h)} hours ${bnNum(m)} minutes`}
    >
      <span className={cn("mr-0.5", tone === "sale" ? "text-muted-foreground" : "text-white")} aria-hidden="true">
        Ends in
      </span>
      {units.map(([v, short, label], i) => (
        <span key={label} className="flex items-center gap-1.5" aria-hidden="true">
          {i > 0 ? <span className="font-semibold opacity-60">:</span> : null}
          <span
            className={cn(
              "relative grid h-8 min-w-9 place-items-center overflow-hidden rounded-lg px-1.5 font-semibold",
              tone === "sale"
                ? "bg-sale text-white shadow-[0_6px_14px_-6px_rgb(189_80_56/0.8)]"
                : "bg-black/25 text-white backdrop-blur-sm",
            )}
          >
            <span key={v} className="block animate-in duration-300 fade-in-0 slide-in-from-top-2">
              {short === "d" ? bnNum(v) : bnDigits(pad(v))}
              <span className="ml-px text-[10px] font-medium">{short}</span>
            </span>
          </span>
        </span>
      ))}
    </p>
  );
}
