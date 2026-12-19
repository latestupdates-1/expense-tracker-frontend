import {
  ArrowLeftRight,
  ChartColumn,
  LayoutDashboard,
  Settings,
  Tags,
  type LucideIcon,
} from "lucide-react";

export interface NavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const navigationItems: ReadonlyArray<NavigationItem> = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
  { label: "Categories", href: "/categories", icon: Tags },
  { label: "Reports", href: "/reports", icon: ChartColumn },
  { label: "Settings", href: "/settings", icon: Settings },
];

/** Returns true when `href` is the active section for the current pathname. */
export function isNavigationItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
