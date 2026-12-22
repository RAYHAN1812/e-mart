import { z } from "zod";

export const TRACKING_KEY = "tracking.config";
export const TRACKING_TAG = "settings:tracking";

/** A container id looks like GTM-ABC123. Nothing else (no scripts, no HTML) can be stored. */
export const gtmIdSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(/^GTM-[A-Z0-9]{4,12}$/, "Use a container id like GTM-ABC123."));

export type TrackingConfig = {
  /** The id to load, or "" for none. */
  gtmId: string;
  /** Whether view_item, add_to_cart, begin_checkout and purchase events go to the dataLayer. */
  ecommerce: boolean;
  /** Where the id came from, for the admin status line. */
  source: "admin" | "deployment" | "none";
};

/**
 * Settings saved in Admin win. With nothing saved yet, the deployment's NEXT_PUBLIC_GTM_ID keeps working exactly as
 * before. A saved "off" turns the tag off even if the deployment has an id.
 */
export function resolveTrackingConfig(raw: unknown, envGtm: string | undefined): TrackingConfig {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const hasSaved = typeof o.gtmEnabled === "boolean";
  const env = envGtm && gtmIdSchema.safeParse(envGtm).success ? envGtm.trim().toUpperCase() : "";
  const ecommerce = o.ecommerce !== false;
  if (!hasSaved) return { gtmId: env, ecommerce, source: env ? "deployment" : "none" };
  const id = gtmIdSchema.safeParse(o.gtmId);
  return o.gtmEnabled && id.success
    ? { gtmId: id.data, ecommerce, source: "admin" }
    : { gtmId: "", ecommerce, source: "none" };
}
