"use client";
import type { DraftInput } from "@/lib/checkout/schema";

/**
 * What a customer typed into an order form and hasn't sent yet, kept in their own browser, so a refresh or a closed tab
 * doesn't lose it. The key ties every save to one incomplete order. Forgotten after a day, and once an order is placed.
 */
const KEY = "sm.form.v1";
const TTL = 24 * 3600 * 1000;

export type CheckoutDraft = Required<
  Pick<DraftInput, "name" | "phone" | "email" | "division" | "district" | "area" | "address" | "note" | "items">
>;
export type RememberedCheckout = {
  key: string;
  at: number;
  draft: CheckoutDraft;
  /** The shop has it too. */ sent: boolean;
};

function readAll(): Record<string, RememberedCheckout> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, RememberedCheckout>;
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v?.key && v.draft && Date.now() - v.at < TTL));
  } catch {
    return {};
  }
}

export const rememberedCheckout = (source: string): RememberedCheckout | undefined => readAll()[source];

export function rememberCheckout(source: string, value: Omit<RememberedCheckout, "at">) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [source]: { ...value, at: Date.now() } }));
  } catch {
    // Storage blocked or full: the details still reach the shop, they just don't survive a refresh.
  }
}

/** Placing an order closes every incomplete order with the same phone number, so nothing is kept for any form. */
export function forgetCheckouts() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
