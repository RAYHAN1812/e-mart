export const channels = {
  facebook: "Facebook",
  instagram: "Instagram",
  google: "Google",
  tiktok: "TikTok",
  email: "Email",
  sms: "SMS",
  whatsapp: "WhatsApp",
  influencer: "Influencer",
  other: "Other",
} as const;
export type Channel = keyof typeof channels;
