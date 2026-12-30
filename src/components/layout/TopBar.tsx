import { useEffect, useRef, useState } from "react";
import { Clock, LogOut } from "lucide-react";
import { useStaff } from "@/context/session";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import { useLocation } from "@/lib/router";
import { findActiveItem, navigationFor } from "./navigation";

const zone = { timeZone: "Africa/Nairobi" } as const;
const dateFmt = new Intl.DateTimeFormat("en-KE", { weekday: "short", day: "numeric", month: "short", ...zone });
const timeFmt = new Intl.DateTimeFormat("en-KE", { hour: "2-digit", minute: "2-digit", ...zone });

/** Phones and tablets: page title, the farm's clock and sign out (computers have the sidebar and the page's own title). Slides away while scrolling down, back when scrolling up. */
export default function TopBar({ onSignOut }: { onSignOut: () => void }) {
  const { user } = useStaff();
  const { pathname } = useLocation();
  const [now, setNow] = useState(() => new Date());
  const [show, setShow] = useState(true);
  const lastY = useRef(0);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    const onScroll = () => {
      const y = window.scrollY;
      setShow(!(y > lastY.current && y > 60));
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearInterval(t);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  if (!user) return null;
  return (
    <header className={`topbar${show ? "" : " away"}`}>
      <span className="topbar-mark"><FarmMark size={40} /></span>
      <h1>{findActiveItem(navigationFor(user.role), pathname)?.label ?? COMPANY}</h1>
      <span className="status-chip topbar-clock"><Clock size={15} aria-hidden="true" /><span>{dateFmt.format(now)}</span><span className="tnum">{timeFmt.format(now)}</span></span>
      <button type="button" className="icon-btn topbar-out" onClick={onSignOut} title="Sign out" aria-label="Sign out"><LogOut size={19} aria-hidden="true" /></button>
    </header>
  );
}
