import { z } from "zod";

export const VERIFICATION_KEY = "checkout.verification";

const action = z.enum(["allow", "hold"]);

/** Admin-set rules for the automatic delivery-history check at checkout. Validated again on the server on every save. */
export const verificationSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  /** Steadfast delivery success rate, in percent. A customer at exactly this rate passes. */
  minSteadfastRate: z.number().min(0).max(100).default(60),
  /** What to do when the rate is below the minimum. */
  onLowRate: action.default("hold"),
  onNoHistory: action.default("allow"),
  onSteadfastUnavailable: action.default("allow"),
  fraudCheckerEnabled: z.boolean().default(true),
  onFraudCheckerUnavailable: action.default("allow"),
  /** How long a checkout waits for the providers. After this they count as unavailable and the rule above applies. */
  timeoutSeconds: z.number().int().min(2).max(10).default(6),
});
export type VerificationSettings = z.infer<typeof verificationSettingsSchema>;

export const defaultVerificationSettings: VerificationSettings = verificationSettingsSchema.parse({});

/** Unknown or damaged stored values fall back to the safe default (off). */
export function parseVerificationSettings(raw: unknown): VerificationSettings {
  const r = verificationSettingsSchema.safeParse(raw ?? {});
  return r.success ? r.data : defaultVerificationSettings;
}
