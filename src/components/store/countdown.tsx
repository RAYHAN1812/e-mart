"use client";
import { useEffect, useState } from "react";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function Countdown({ endsAt }: { endsAt: string }) {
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
  return (
    <p className="tabular flex items-center gap-1.5 text-sm text-sale" aria-live="off">
      <span className="text-muted-foreground">Ends in</span>
      {d > 0 ? <span className="rounded bg-sale px-1.5 py-0.5 font-semibold text-white">{d}d</span> : null}
      <span className="rounded bg-sale px-1.5 py-0.5 font-semibold text-white">{pad(h)}h</span>
      <span className="rounded bg-sale px-1.5 py-0.5 font-semibold text-white">{pad(m)}m</span>
      <span className="rounded bg-sale px-1.5 py-0.5 font-semibold text-white">{pad(s)}s</span>
    </p>
  );
}
