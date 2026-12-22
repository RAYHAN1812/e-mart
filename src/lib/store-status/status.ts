import { z } from "zod";

export const STORE_STATUS_KEY = "store.status";
export const STORE_STATUS_TAG = "settings:store-status";
export const defaultPauseMessage = "সাময়িকভাবে অর্ডার নেওয়া বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।";

export const storeStatusSchema = z.object({
  ordersPaused: z.boolean().default(false),
  message: z.string().trim().max(300).default(""),
});
export type StoreStatus = z.infer<typeof storeStatusSchema>;

/** Anything missing or damaged means "open": a bad row must never close the shop. */
export function parseStoreStatus(raw: unknown): StoreStatus {
  const r = storeStatusSchema.safeParse(raw ?? {});
  return r.success ? r.data : { ordersPaused: false, message: "" };
}
export const pauseMessage = (s: StoreStatus) => s.message || defaultPauseMessage;
