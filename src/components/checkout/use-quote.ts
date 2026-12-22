"use client";

import { useEffect, useState, useTransition } from "react";
import { quoteAction } from "@/app/(store)/checkout/actions";
import type { Quote } from "@/lib/checkout/types";

const TRIES = 8;

/**
 * The total for these products, always worked out by the database. After a lost connection it asks again by itself,
 * waiting longer each time, and at once when the phone is back online, so the shopper's typed details are never lost.
 * While `failed` is true, `quote` is still the last good answer, for what was chosen before.
 * `items` is the JSON of the chosen products, so a new array with the same content doesn't ask twice.
 */
export function useQuote(items: string, district = "", area = "") {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [failed, setFailed] = useState(0);
  const [round, setRound] = useState(0);
  const [quoting, start] = useTransition();

  useEffect(() => {
    const parsed = JSON.parse(items) as { variant_id: string; quantity: number; landing?: string }[];
    if (!parsed.length) return;
    let alive = true; // ignore an older answer that arrives after a newer one
    start(async () => {
      const q = await quoteAction(parsed, district, area).catch(() => null);
      if (!alive) return;
      if (q) setQuote(q);
      setFailed((n) => (q ? 0 : n + 1));
    });
    return () => {
      alive = false;
    };
  }, [items, district, area, round]);

  useEffect(() => {
    if (!failed || failed > TRIES) return;
    const again = () => setRound((n) => n + 1);
    const timer = setTimeout(again, Math.min(20_000, 1_000 * 2 ** failed));
    window.addEventListener("online", again);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", again);
    };
  }, [failed]);

  return { quote, setQuote, quoting, failed: failed > 0 };
}
