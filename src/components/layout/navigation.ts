import { Home, type LucideIcon } from "lucide-react";
import type { UserRole } from "@/services/authStorage";

export type NavItem = {
  label: string;
  path: string;
  Icon: LucideIcon;
  /** label on the mobile bottom bar (defaults to the first word of label) */
  short?: string;
};
export type NavSection = { title?: string; items: NavItem[] };

export const ROLE_LABELS: Record<UserRole, string> = { owner: "Owner", manager: "Manager", worker: "Worker" };

export const NAVIGATION: NavSection[] = [{ items: [{ label: "Home", path: "/", Icon: Home }] }];

/** The nav item that best matches the current path (longest match wins; "/" only matches exactly). */
export function findActiveItem(sections: NavSection[], pathname: string): NavItem | undefined {
  return sections
    .flatMap((s) => s.items)
    .filter(({ path }) => pathname === path || (path !== "/" && pathname.startsWith(`${path}/`)))
    .sort((a, b) => b.path.length - a.path.length)[0];
}
