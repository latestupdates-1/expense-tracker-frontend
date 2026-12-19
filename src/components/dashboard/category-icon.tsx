import {
  Briefcase,
  Car,
  CircleDollarSign,
  Clapperboard,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  ReceiptText,
  ShoppingBag,
  Tag,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Salary: Wallet,
  Freelancing: Laptop,
  Business: Briefcase,
  Investments: TrendingUp,
  "Other Income": CircleDollarSign,
  Food: UtensilsCrossed,
  Transport: Car,
  Housing: House,
  Healthcare: HeartPulse,
  Education: GraduationCap,
  Shopping: ShoppingBag,
  Entertainment: Clapperboard,
  Utilities: Zap,
  "Other Expenses": ReceiptText,
};

interface CategoryIconProps {
  categoryName: string | null | undefined;
  className?: string;
}

/** Small, consistent icon for a category name; falls back to a neutral tag. */
export function CategoryIcon({ categoryName, className }: CategoryIconProps) {
  const Icon = (categoryName ? CATEGORY_ICONS[categoryName] : undefined) ?? Tag;
  return <Icon className={className} aria-hidden="true" />;
}
