export const draftStatus = {
  open: ["Open", "warning"],
  recovered: ["Converted to order", "success"],
  converted: ["Customer ordered themselves", "success"],
  dismissed: ["Dismissed", "neutral"],
} as const;
