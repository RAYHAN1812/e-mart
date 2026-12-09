export const channels = {
  facebook: "ফেসবুক",
  instagram: "ইনস্টাগ্রাম",
  google: "গুগল",
  tiktok: "টিকটক",
  email: "ইমেইল",
  sms: "এসএমএস",
  whatsapp: "হোয়াটসঅ্যাপ",
  influencer: "ইনফ্লুয়েন্সার",
  other: "অন্যান্য",
} as const;
export type Channel = keyof typeof channels;
