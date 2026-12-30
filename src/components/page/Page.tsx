import type { ReactNode } from "react";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Link } from "@/lib/router";

/*
 * Shared page scaffolding so every screen opens the same way as the dashboard:
 * a light header (title, subtitle, optional headline figure, actions) and an optional panel of figures. Styles live in styles/page.css (.pg-*).
 */

export type Tone = "navy" | "green" | "gold" | "red" | "teal" | "gray";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  metric,
  actions,
  greeting,
}: {
  /** Small line above the title, e.g. the date */
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Headline figure shown on the right, e.g. { label: "Total sales", value: "KES 12,400" } */
  metric?: { label: ReactNode; value: ReactNode; tone?: Tone };
  actions?: ReactNode;
  /** Not the page's name but a hello, so phones show it too (the top bar already has the name). */
  greeting?: boolean;
}) {
  return (
    <header className={`pg-head${greeting ? " pg-greeting" : ""}`}>
      <div className="pg-head-main">
        <div className="min-w-0">
          {eyebrow && <p className="pg-eyebrow">{eyebrow}</p>}
          <h1 className="pg-title">{title}</h1>
          {subtitle && <p className="pg-sub">{subtitle}</p>}
        </div>
      </div>
      {(metric || actions) && (
        <div className="pg-head-side">
          {metric && (
            <div className={`pg-metric tone-${metric.tone ?? "navy"}`}>
              <span>{metric.label}</span>
              <b>{metric.value}</b>
            </div>
          )}
          {actions && <div className="pg-actions">{actions}</div>}
        </div>
      )}
    </header>
  );
}

export function StatTiles({ children, cols }: { children: ReactNode; cols?: 2 | 3 | 4 | 5 }) {
  return <div className={`pg-stats${cols ? ` cols-${cols}` : ""}`}>{children}</div>;
}

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = "navy",
  title,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  title?: string;
}) {
  return (
    <div className="pg-stat" title={title}>
      <div className="pg-stat-top">
        <span className="pg-stat-label">{label}</span>
        {Icon && (
          <span className={`pg-chip tone-${tone}`} aria-hidden="true">
            <Icon size={18} />
          </span>
        )}
      </div>
      <div className="pg-stat-value">{value}</div>
      {hint && <div className="pg-stat-hint">{hint}</div>}
    </div>
  );
}

/** Segmented control for switching views (replaces the white-on-navy toggles in the old banners). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode; icon?: LucideIcon }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map(({ value: v, label: l, icon: I }) => (
        <button key={v} type="button" role="tab" aria-selected={v === value} className={v === value ? "on" : ""} onClick={() => onChange(v)}>
          {I && <I size={15} />}
          {l}
        </button>
      ))}
    </div>
  );
}

/** A titled card. `flush` when the content brings its own edges (rows, tasks). */
export function Card({ title, sub, link, side, flush, id, children }: {
  title: string; sub?: ReactNode; link?: { to: string; label: string }; side?: ReactNode; flush?: boolean; id?: string; children: ReactNode;
}) {
  return (
    <section className={`fa-card${flush ? " flush" : ""}`} id={id} aria-label={title}>
      <header className="fa-card-head">
        <div><h2>{title}</h2>{sub && <p className="fa-card-sub">{sub}</p>}</div>
        {side}
        {link && <Link to={link.to} className="fa-card-link">{link.label} <ArrowUpRight size={15} aria-hidden="true" /></Link>}
      </header>
      {children}
    </section>
  );
}

/** One thing somebody still has to do, with the button that does it. */
export function Task({ icon: Icon, tone, title, count, text, children }: { icon: LucideIcon; tone: Tone; title: string; count?: number; text: ReactNode; children?: ReactNode }) {
  return (
    <div className={`fa-task tone-${tone}`}>
      <p className="fa-task-title">{title}{count !== undefined && <span className="fa-count">{count}</span>}</p>
      <p className="fa-task-text">{text}</p>
      <span className="fa-task-icon"><Icon size={20} aria-hidden="true" /></span>
      {children && <div className="fa-task-do">{children}</div>}
    </div>
  );
}
