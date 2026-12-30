import { Activity, BarChart3, Bird, Boxes, Clock, Egg, FileText, HeartPulse, Home, PackageCheck, PackageSearch, Receipt, Settings, ShoppingBasket, Truck, UserCircle2, UserSquare2, Users, type LucideIcon } from "lucide-react";
import type { Role } from "@shared/schemas";

export type NavItem = {
  label: string;
  path: string;
  Icon: LucideIcon;
  roles: readonly Role[];
  /** heading above it in the sidebar */
  group: "Farm" | "Sales" | "Stores" | "Money" | "People" | "System";
  /** label on the mobile bottom bar (defaults to the first word of label) */
  short?: string;
  /** a phone's bottom bar has room for four; the rest are under "More" */
  tab?: boolean;
};

export const ROLE_LABELS: Record<Role, string> = { owner: "Owner", manager: "Manager", worker: "Farm worker" };
export const ROLE_HINTS: Record<Role, string> = { owner: "Sees and changes everything.", manager: "Runs the farm day to day and sells eggs.", worker: "Records farm work. Never sees money." };

const ALL = ["owner", "manager", "worker"] as const;
const MANAGERS = ["owner", "manager"] as const;
const OWNER = ["owner"] as const;
/** The staff side's pages, in order. */
export const NAVIGATION: NavItem[] = [
  { label: "Dashboard", path: "/farm", Icon: Home, roles: ALL, group: "Farm", tab: true },
  { label: "Eggs collection", path: "/farm/eggs", Icon: Egg, roles: ALL, group: "Farm", tab: true },
  { label: "Flock", path: "/farm/flock", Icon: Bird, roles: ALL, group: "Farm", tab: true },
  { label: "Health", path: "/farm/health", Icon: HeartPulse, roles: ALL, group: "Farm" },
  { label: "Sell", path: "/farm/sell", Icon: ShoppingBasket, roles: MANAGERS, group: "Sales", tab: true },
  { label: "Orders", path: "/farm/orders", Icon: PackageCheck, roles: ALL, group: "Sales", tab: true },
  { label: "Sales and invoices", path: "/farm/sales", Icon: FileText, roles: MANAGERS, group: "Sales" },
  { label: "Customers", path: "/farm/customers", Icon: UserSquare2, roles: MANAGERS, group: "Sales" },
  { label: "Stores", path: "/farm/stores", Icon: Boxes, roles: ALL, group: "Stores" },
  { label: "Buying", path: "/farm/buying", Icon: PackageSearch, roles: MANAGERS, group: "Stores" },
  { label: "Suppliers", path: "/farm/suppliers", Icon: Truck, roles: MANAGERS, group: "Stores" },
  { label: "Expenses", path: "/farm/expenses", Icon: Receipt, roles: MANAGERS, group: "Money" },
  { label: "Reports", path: "/farm/reports", Icon: BarChart3, roles: MANAGERS, group: "Money" },
  { label: "Attendance", path: "/farm/attendance", Icon: Clock, roles: ALL, group: "People" },
  { label: "Staff", path: "/farm/staff", Icon: Users, roles: OWNER, group: "People" },
  { label: "My account", path: "/farm/account", Icon: UserCircle2, roles: ALL, group: "People", short: "Me" },
  { label: "Activity", path: "/farm/activity", Icon: Activity, roles: OWNER, group: "System" },
  { label: "Settings", path: "/farm/settings", Icon: Settings, roles: OWNER, group: "System" },
];

export const navigationFor = (role: Role) => NAVIGATION.filter((item) => item.roles.includes(role));

/** The nav item that best matches the current path (longest match wins; "/farm" only matches exactly). */
export function findActiveItem(items: NavItem[], pathname: string): NavItem | undefined {
  return items
    .filter(({ path }) => pathname === path || (path !== "/farm" && pathname.startsWith(`${path}/`)))
    .sort((a, b) => b.path.length - a.path.length)[0];
}
