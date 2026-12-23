/**
 * Every request limit in one place, so the numbers staff see in Settings are the ones in force.
 * "ip" limits only stop floods and are generous on purpose: many Bangladeshi mobile customers share one address. The
 * limits that decide for one person use their phone number, email, account or browser.
 */
export const LIMITS = {
  "staff-login-ip": { max: 60, seconds: 900, label: "Staff sign-in attempts from one network" },
  "staff-login": { max: 8, seconds: 900, label: "Staff sign-in attempts for one email" },
  "login-ip": { max: 60, seconds: 900, label: "Customer sign-in attempts from one network" },
  login: { max: 8, seconds: 900, label: "Customer sign-in attempts for one email" },
  "signup-ip": { max: 40, seconds: 3600, label: "New accounts from one network" },
  "reset-ip": { max: 30, seconds: 3600, label: "Password reset requests from one network" },
  reset: { max: 3, seconds: 3600, label: "Password reset requests for one email" },
  "order-ip": { max: 40, seconds: 600, label: "Orders from one network" },
  "order-phone": { max: 5, seconds: 3600, label: "Order attempts with one phone number" },
  "quote-ip": { max: 600, seconds: 600, label: "Price calculations from one network" },
  "fees-ip": { max: 300, seconds: 600, label: "Delivery charge lookups from one network" },
  "draft-ip": { max: 300, seconds: 600, label: "Saved checkout drafts from one network" },
  "track-ip": { max: 60, seconds: 600, label: "Order tracking lookups from one network" },
  "track-phone": { max: 20, seconds: 3600, label: "Order tracking lookups for one phone number" },
  "track-order": { max: 20, seconds: 3600, label: "Order tracking lookups for one order number" },
  "api-ip": { max: 200, seconds: 10, label: "Search and product list requests from one network" },
  "meta-ip": { max: 600, seconds: 600, label: "Meta ad events from one network" },
  review: { max: 5, seconds: 3600, label: "Reviews from one account" },
  "newsletter-ip": { max: 30, seconds: 3600, label: "Newsletter sign-ups from one network" },
  media: { max: 600, seconds: 3600, label: "Pictures added by one staff member" },
  verification_recheck: { max: 10, seconds: 3600, label: "History rechecks by one staff member" },
} as const;
export type LimitName = keyof typeof LIMITS;
