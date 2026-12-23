import { isBdPhone } from "@/lib/checkout/messages";

/** How far a customer got with the order form: the details they gave, and what staff still have to ask for. */
export function checkoutProgress(d: {
  customer_name: string | null;
  phone: string | null;
  address_line: string | null;
  items: unknown[];
}) {
  const steps = [
    { ok: (d.customer_name ?? "").trim().length >= 2, missing: "name" },
    { ok: isBdPhone(d.phone ?? ""), missing: d.phone ? "complete mobile number" : "mobile number" },
    { ok: (d.address_line ?? "").trim().length >= 5, missing: d.address_line ? "full address" : "address" },
    { ok: d.items.length > 0, missing: "product" },
  ];
  return {
    done: steps.filter((s) => s.ok).length,
    total: steps.length,
    missing: steps.filter((s) => !s.ok).map((s) => s.missing),
  };
}

/** Statuses that carry fraud-check details; shown only to staff who can view risk. */
export const riskStatuses: string[] = ["held", "approved", "rejected"];

export const draftStatus = {
  held: ["Held for review", "warning"],
  open: ["Open", "warning"],
  approved: ["Approved", "success"],
  rejected: ["Rejected", "neutral"],
  recovered: ["Converted to order", "success"],
  converted: ["Customer ordered themselves", "success"],
  dismissed: ["Dismissed", "neutral"],
} as const;
