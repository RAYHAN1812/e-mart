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
