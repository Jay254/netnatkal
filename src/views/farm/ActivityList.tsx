import { formatDay } from "@shared/time";
import { timeOf } from "./egg-entries";

export type LogEvent = {
  id: string; at: string; who: string | null; customer: boolean; action: string; description: string | null;
  ip?: string | null; entity?: string | null; details?: { before?: unknown; after?: unknown } | null;
};
export type Activity = { events: LogEvent[]; people?: string[] };

/** The log names the table a change was written to; the owner reads what it is. */
const RECORDS: Record<string, string> = {
  attendance: "Attendance", business_details: "Business details", cash_closes: "Cash count", counting_modes: "Counting",
  customers: "Customers", egg_movements: "Eggs", expenses: "Expenses", flock_batches: "Batches", flock_events: "Flock",
  flock_groups: "Flock groups", health_products: "Health", item_movements: "Stores", items: "Store items", payments: "Payments",
  places: "Places", prices: "Prices", purchases: "Buying", sales: "Sales", staff: "Staff", suppliers: "Suppliers", treatments: "Treatments",
};
const recordName = (entity: string) => RECORDS[entity] ?? entity.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

const shown = (v: unknown) => (v === null || v === undefined || v === "" ? "-" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** What a change did: each field whose value differs, before → after. */
function changes(details: LogEvent["details"]): [string, string, string][] {
  const before = (details?.before ?? {}) as Record<string, unknown>;
  const after = (details?.after ?? {}) as Record<string, unknown>;
  if (typeof before !== "object" || typeof after !== "object") return [];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => k !== "id" && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => [k, shown(before[k]), shown(after[k])]);
}

function Who({ e }: { e: LogEvent }) {
  return <><b>{e.who ?? "System"}</b>{e.customer && <span className="pill pill-gray al-pill">Customer</span>}</>;
}

/** One entry. Tapping it shows where it came from and what it changed, when that was recorded. */
function Entry({ e }: { e: LogEvent }) {
  const diff = changes(e.details);
  const line = <><Who e={e} /><span>{e.action}{e.description && ` · ${e.description}`}</span></>;
  if (!e.ip && !e.entity && !diff.length) return <li className="al-entry"><time>{timeOf(e.at)}</time><p>{line}</p></li>;
  return (
    <li className="al-entry">
      <time>{timeOf(e.at)}</time>
      <details>
        <summary>{line}</summary>
        <dl className="al-more">
          {e.ip && <div><dt>IP address</dt><dd>{e.ip}</dd></div>}
          {e.entity && <div><dt>Applies to</dt><dd>{recordName(e.entity)}</dd></div>}
          {diff.map(([k, b, a]) => <div key={k}><dt>{k}</dt><dd>{b} → {a}</dd></div>)}
        </dl>
      </details>
    </li>
  );
}

/** Entries next to each other with the same person and action, as one row that opens. */
function groups(events: LogEvent[]) {
  const out: LogEvent[][] = [];
  for (const e of events) {
    const last = out.at(-1)?.[0];
    if (last && last.who === e.who && last.action === e.action && last.customer === e.customer) out.at(-1)!.push(e);
    else out.push([e]);
  }
  return out;
}

/** The log, one heading per day, newest first. Repeats collapse into one row. */
export function ActivityList({ events, label = "Latest changes" }: { events: LogEvent[]; label?: string }) {
  const days = [...new Set(events.map((e) => formatDay(e.at)))];
  return (
    <div className="fa-log" tabIndex={0} role="group" aria-label={label}>
      {days.map((day) => (
        <section key={day}>
          <h3>{day}</h3>
          <ul>
            {groups(events.filter((e) => formatDay(e.at) === day)).map((g) => g.length === 1 ? <Entry key={g[0].id} e={g[0]} /> : (
              <li key={g[0].id} className="al-entry al-group">
                <time>{timeOf(g[0].at)}</time>
                <details>
                  <summary><Who e={g[0]} /><span>{g[0].action} × {g.length}{timeOf(g.at(-1)!.at) !== timeOf(g[0].at) && ` · ${timeOf(g.at(-1)!.at)}–${timeOf(g[0].at)}`}</span></summary>
                  <ul>{g.map((e) => <Entry key={e.id} e={e} />)}</ul>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
