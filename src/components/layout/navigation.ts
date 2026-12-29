import { Bird, Egg, Home, Settings, UserCircle2, Users, type LucideIcon } from "lucide-react";
import type { Role } from "@shared/schemas";

export type NavItem = {
  label: string;
  path: string;
  Icon: LucideIcon;
  roles: readonly Role[];
  /** label on the mobile bottom bar (defaults to the first word of label) */
  short?: string;
};

export const ROLE_LABELS: Record<Role, string> = { owner: "Owner", manager: "Manager", worker: "Farm worker" };

const ALL = ["owner", "manager", "worker"] as const;
/** The staff side's pages, in order. The first four a person can use become the phone's bottom bar. */
export const NAVIGATION: NavItem[] = [
  { label: "Today", path: "/farm", Icon: Home, roles: ALL },
  { label: "Eggs", path: "/farm/eggs", Icon: Egg, roles: ALL },
  { label: "Flock", path: "/farm/flock", Icon: Bird, roles: ALL },
  { label: "Staff", path: "/farm/staff", Icon: Users, roles: ["owner"] },
  { label: "Settings", path: "/farm/settings", Icon: Settings, roles: ["owner"] },
  { label: "My account", path: "/farm/account", Icon: UserCircle2, roles: ALL, short: "Me" },
];

export const navigationFor = (role: Role) => NAVIGATION.filter((item) => item.roles.includes(role));

/** The nav item that best matches the current path (longest match wins; "/farm" only matches exactly). */
export function findActiveItem(items: NavItem[], pathname: string): NavItem | undefined {
  return items
    .filter(({ path }) => pathname === path || (path !== "/farm" && pathname.startsWith(`${path}/`)))
    .sort((a, b) => b.path.length - a.path.length)[0];
}
