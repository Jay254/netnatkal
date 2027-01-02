import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "@/lib/router";
import { LogOut, MoreHorizontal, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useStaff } from "@/context/session";
import { photoUrl } from "@/lib/photo";
import { COMPANY } from "@shared/brand";
import FarmMark from "@/components/FarmMark";
import { ROLE_LABELS, findActiveItem, navigationFor } from "./navigation";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSignOut: () => void;
}

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "U";

/** Brand-header sidebar (desktop) and a bottom tab bar with a "More" drawer (mobile). */
function Sidebar({ collapsed, onToggleCollapse, onSignOut }: SidebarProps) {
  const { user } = useStaff();
  const location = useLocation();
  // When collapsed, hovering the rail temporarily expands it as an overlay.
  const [peek, setPeek] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // The menu is longer than most screens: keep the page you are on in view.
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = rail.current;
    const here = box?.querySelector<HTMLElement>(".nav-item.active");
    if (!box || !here) return;
    const [b, h] = [box.getBoundingClientRect(), here.getBoundingClientRect()];
    if (h.bottom > b.bottom) box.scrollTop += h.bottom - b.bottom + 48;
    else if (h.top < b.top) box.scrollTop -= b.top - h.top + 48;
  }, [location.pathname]);

  if (!user) return null;

  const allItems = navigationFor(user.role);
  const active = findActiveItem(allItems, location.pathname);
  const name = user.name || "User";
  const photo = photoUrl(user.id, user.photo);
  // eslint-disable-next-line @next/next/no-img-element -- a small private photo from our own API; next/image would send it through its optimiser
  const face = photo ? <img src={photo} alt="" className="av-img" /> : initialsOf(name);

  // Mobile: up to 4 tabs, plus "More" when there are extra items.
  const tabs = allItems.length <= 5 ? allItems : allItems.filter((item) => item.tab).slice(0, 4);
  const groupsOf = (items: typeof allItems) => [...new Set(items.map((item) => item.group))].map((group) => ({ group, items: items.filter((item) => item.group === group) }));
  const hasMore = allItems.length > tabs.length;

  const navLink = (item: (typeof allItems)[number], onClick?: () => void) => {
    const isActive = item === active;
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={onClick}
        className={`nav-item${isActive ? " active" : ""}`}
        aria-current={isActive ? "page" : undefined}
        title={collapsed && !peek ? item.label : undefined}
      >
        <item.Icon size={20} aria-hidden="true" />
        <span className="nav-label">{item.label}</span>
      </Link>
    );
  };

  return (
    <>
      <aside
        className={`sidebar${collapsed ? " collapsed" : ""}${collapsed && peek ? " peek" : ""}`}
        onMouseEnter={() => collapsed && setPeek(true)}
        onMouseLeave={() => setPeek(false)}
      >
        <div className="sidebar-inner">
          <div className="sidebar-head">
            <button
              onClick={onToggleCollapse}
              className="sidebar-collapse-btn"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
            <div className="farm-brand">
              <FarmMark size={44} />
              <b>{COMPANY}</b>
            </div>
          </div>

          <nav className="nav-scroll" aria-label="Main" ref={rail}>
            {groupsOf(allItems).map(({ group, items }) => (
              <div className="nav-group" key={group}>
                <div className="nav-group-label">{group}</div>
                {items.map((item) => navLink(item))}
              </div>
            ))}
          </nav>

          <div className="sidebar-foot">
            <div className="sidebar-user">
              <div className="av av-sm" style={{ background: "var(--green)" }}>{face}</div>
              <div className="sidebar-user-meta">
                <b>{name}</b>
                <span>{ROLE_LABELS[user.role]}</span>
              </div>
              <button type="button" onClick={onSignOut} className="sidebar-logout-btn" title="Sign out" aria-label="Sign out"><LogOut size={18} aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile bottom nav */}
      <nav className="bottomnav" aria-label="Main">
        {tabs.map((item) => {
          const isActive = item === active;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`bn-item${isActive ? " on" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <item.Icon size={22} aria-hidden="true" />
              <span>{item.short ?? item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
        {hasMore && (
          <button
            type="button"
            className={`bn-item${active && !tabs.includes(active) ? " on" : ""}`}
            onClick={() => setMoreOpen(true)}
          >
            <MoreHorizontal size={22} aria-hidden="true" />
            <span>More</span>
          </button>
        )}
      </nav>

      {moreOpen && (
        <>
          <div className="drawer-back" onClick={() => setMoreOpen(false)} />
          <div className="drawer nav-drawer" role="dialog" aria-label="Menu">
            <div className="nav-drawer-head">
              <div className="row">
                <div className="av av-md" style={{ background: "var(--green)" }}>{face}</div>
                <div className="col" style={{ minWidth: 0 }}>
                  <b className="nav-drawer-name">{name}</b>
                  <span className="muted" style={{ fontSize: 12 }}>{ROLE_LABELS[user.role]}</span>
                </div>
              </div>
              <button className="icon-btn" onClick={() => setMoreOpen(false)} aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            <nav className="nav-drawer-body">
              {groupsOf(allItems.filter((item) => !tabs.includes(item))).map(({ group, items }) => (
                <div className="nav-group" key={group}>
                  <div className="nav-group-label">{group}</div>
                  {items.map((item) => navLink(item, () => setMoreOpen(false)))}
                </div>
              ))}
            </nav>
            <div className="nav-drawer-foot">
              <button
                className="btn btn-ghost btn-block"
                onClick={() => {
                  setMoreOpen(false);
                  onSignOut();
                }}
              >
                <LogOut size={16} /> Sign out
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export default Sidebar;
