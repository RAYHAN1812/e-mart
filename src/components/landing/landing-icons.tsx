import {
  Award,
  BadgePercent,
  CheckCircle2,
  Clock,
  Gift,
  Headphones,
  Heart,
  House,
  Leaf,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  SquarePen,
  Star,
  ThumbsUp,
  Truck,
  Undo2,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

const iconMap: Record<string, LucideIcon> = {
  check: CheckCircle2,
  shield: ShieldCheck,
  truck: Truck,
  sparkles: Sparkles,
  zap: Zap,
  award: Award,
  heart: Heart,
  star: Star,
  clock: Clock,
  "thumbs-up": ThumbsUp,
  package: Package,
  leaf: Leaf,
  "badge-percent": BadgePercent,
  refresh: RefreshCw,
  undo: Undo2,
  headphones: Headphones,
  cart: ShoppingCart,
  edit: SquarePen,
  phone: Phone,
  home: House,
  wallet: Wallet,
  gift: Gift,
};

export function LandingIcon({ name, className }: { name: string; className?: string }) {
  if (name === "none") return null;
  if (name === "tick")
    return (
      <span aria-hidden className={className}>
        ✅
      </span>
    );
  const Icon = iconMap[name] ?? CheckCircle2;
  return <Icon className={className} aria-hidden />;
}

export const FEATURE_ICON_LABELS: { value: string; label: string }[] = [
  { value: "check", label: "Check" },
  { value: "shield", label: "Shield" },
  { value: "truck", label: "Delivery" },
  { value: "sparkles", label: "Sparkles" },
  { value: "zap", label: "Fast" },
  { value: "award", label: "Quality" },
  { value: "heart", label: "Love" },
  { value: "star", label: "Star" },
  { value: "clock", label: "Time" },
  { value: "thumbs-up", label: "Trusted" },
  { value: "package", label: "Package" },
  { value: "leaf", label: "Natural" },
  { value: "badge-percent", label: "Discount" },
  { value: "refresh", label: "Warranty" },
  { value: "undo", label: "Return" },
  { value: "headphones", label: "Support" },
  { value: "cart", label: "Cart" },
  { value: "edit", label: "Fill in" },
  { value: "phone", label: "Phone call" },
  { value: "home", label: "Home" },
  { value: "wallet", label: "Payment" },
  { value: "gift", label: "Gift" },
  { value: "tick", label: "Green tick ✅" },
  { value: "none", label: "None (no symbol)" },
];

export const TRUST_ICON_LABELS: { value: string; label: string }[] = [
  { value: "truck", label: "Delivery" },
  { value: "shield", label: "Shield" },
  { value: "undo", label: "Return" },
  { value: "clock", label: "Fast" },
  { value: "award", label: "Genuine" },
  { value: "headphones", label: "Support" },
  { value: "check", label: "Verified" },
  { value: "package", label: "COD" },
];
