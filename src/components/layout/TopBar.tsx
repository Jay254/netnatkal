import { useStaff } from "@/context/session";
import FarmMark from "@/components/FarmMark";
import { useLocation } from "@/lib/router";
import { findActiveItem, navigationFor } from "./navigation";

const dateFmt = new Intl.DateTimeFormat("en-KE", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Nairobi" });

/** Page title and today's date on the farm. */
export default function TopBar() {
  const { user } = useStaff();
  const { pathname } = useLocation();
  if (!user) return null;
  return (
    <header className="topbar">
      <span className="topbar-mark"><FarmMark size={34} /></span>
      <h1>{findActiveItem(navigationFor(user.role), pathname)?.label ?? "Natnate Limited"}</h1>
      <time className="topbar-date">{dateFmt.format(new Date())}</time>
    </header>
  );
}
