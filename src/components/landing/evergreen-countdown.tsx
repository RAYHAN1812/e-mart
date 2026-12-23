"use client";
import { useEffect, useState } from "react";
import { bnDigits, bnNum } from "@/lib/bn";
import { textOf, type LandingTexts } from "@/lib/landing/texts";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return {
    d: Math.floor(s / 86400),
    h: Math.floor((s % 86400) / 3600),
    m: Math.floor((s % 3600) / 60),
    s: s % 60,
  };
}

/**
 * Landing page countdown supporting both fixed timestamps and evergreen
 * per-visitor rolling timers stored in localStorage.
 */
export function LandingCountdown({
  mode,
  endsAt,
  evergreenHours = 12,
  storageKey,
  label = "অফার শেষ হতে বাকি",
  accentColor = "#DC2626",
  textColor = "#FFFFFF",
  texts,
}: {
  mode: "fixed" | "evergreen";
  endsAt?: string | null;
  evergreenHours?: number;
  storageKey: string;
  label?: string;
  accentColor?: string;
  textColor?: string;
  /** The page's own wording of the units. */
  texts?: LandingTexts;
}) {
  const [targetMs, setTargetMs] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const duration = Math.max(1, Math.min(72, evergreenHours)) * 3600_000;
    let resolved: number | null = null;
    if (mode === "fixed" && endsAt) {
      const parsed = Date.parse(endsAt);
      if (!Number.isNaN(parsed) && parsed > Date.now()) resolved = parsed;
    } else if (mode === "evergreen") {
      try {
        const key = `sm.lp.timer.${storageKey}.${evergreenHours}`;
        const stored = Number(window.localStorage.getItem(key));
        if (stored && stored > Date.now()) {
          resolved = stored;
        } else {
          resolved = Date.now() + duration;
          window.localStorage.setItem(key, String(resolved));
        }
      } catch {
        resolved = Date.now() + duration;
      }
    }
    const init = setTimeout(() => {
      setTargetMs(resolved);
      setNow(Date.now());
    }, 0);
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(interval);
    };
  }, [mode, endsAt, evergreenHours, storageKey]);

  if (targetMs === null || now === null) return null;
  const remaining = targetMs - now;
  if (mode === "fixed" && remaining <= 0) return null;

  const { d, h, m, s } = parts(remaining);
  const pad = (n: number) => String(n).padStart(2, "0");
  const units = [
    ...(d > 0 ? [[bnNum(d), "cd_days"] as const] : []),
    [bnDigits(pad(h)), "cd_hours"] as const,
    [bnDigits(pad(m)), "cd_minutes"] as const,
    [bnDigits(pad(s)), "cd_seconds"] as const,
  ];

  return (
    <div
      role="timer"
      aria-label={`${label} ${d ? `${d} days ` : ""}${h} hours ${m} minutes ${s} seconds`}
      className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start"
    >
      {label ? (
        <span data-lp="countdown" className="text-xs font-semibold tracking-wide uppercase opacity-80">
          {label}
        </span>
      ) : null}
      <div className="flex items-center gap-1.5">
        {units.map(([val, unit], i) => (
          <div key={unit} className="flex items-center gap-1.5">
            {i > 0 ? (
              <span className="font-bold opacity-50" aria-hidden>
                :
              </span>
            ) : null}
            <div
              className="flex min-w-12 flex-col items-center rounded-lg px-2 py-1 shadow-sm"
              style={{ backgroundColor: accentColor, color: textColor }}
            >
              <span className="text-base leading-tight font-bold tabular-nums">{val}</span>
              {textOf(texts, unit) ? (
                <span data-lp={unit} className="text-[10px] leading-none opacity-85">
                  {textOf(texts, unit)}
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
