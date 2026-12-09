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
  if (now === null) return null;
  const { d, h, m, s } = parts(Date.parse(endsAt) - now);
  const pad = (n: number) => String(n).padStart(2, "0");
  const units = [
    ...(d > 0 ? [[d, "দিন", "days"] as const] : []),
    [h, "ঘ", "hours"],
    [m, "মি", "minutes"],
    [s, "সে", "seconds"],
  ] as const;
  return (
    <p
      role="timer"
      className={cn("tabular flex items-center gap-1.5 text-sm", tone === "sale" ? "text-sale" : "text-white")}
      aria-label={`শেষ হবে ${d ? `${bnNum(d)} দিন ` : ""}${bnNum(h)} ঘণ্টা ${bnNum(m)} মিনিটে`}
    >
      <span className={cn("mr-0.5", tone === "sale" ? "text-muted-foreground" : "text-white")} aria-hidden="true">
        শেষ হবে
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
              {short === "দিন" ? bnNum(v) : bnDigits(pad(v))}
              <span className="ml-px text-[10px] font-medium">{short}</span>
            </span>
          </span>
        </span>
      ))}
    </p>
  );
}
