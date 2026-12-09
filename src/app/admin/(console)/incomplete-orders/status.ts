export const draftStatus = {
  open: ["খোলা", "warning"],
  recovered: ["অর্ডারে রূপান্তরিত", "success"],
  converted: ["গ্রাহক নিজে অর্ডার করেছেন", "success"],
  dismissed: ["বাতিল", "neutral"],
} as const;
