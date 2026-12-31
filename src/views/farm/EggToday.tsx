import { Egg, Plus, Warehouse } from "lucide-react";
import { formatEggs, modeOn } from "@shared/eggs";
import { formatMoment } from "@shared/time";
import { traysOf } from "./dashboard-parts";
import type { EggsNow } from "./eggs-types";

/** Two cards above the tables: what is in the store, and today's collection with a button while it is missing. */
export default function EggToday({ eggs, ready, onRecord }: { eggs: EggsNow; ready: boolean; onRecord: () => void }) {
  const store = traysOf(Math.max(0, eggs.stock));
  const done = eggs.collections.map((c) => c.collection!);
  const good = traysOf(done.reduce((n, c) => n + c.good, 0));
  const broken = done.reduce((n, c) => n + c.broken, 0);
  const perGroup = modeOn(eggs.day, eggs.modes) === "per_group";
  return (
    <section aria-label="Eggs">
      <ul className="db-stats ep-stats">
        <li className="db-stat">
          <div className="db-stat-top">
            <div>
              <p className="db-stat-label">In store</p>
              {eggs.stock < 0
                ? <p className="ep-below"><b>Below zero: {formatEggs(-eggs.stock)}</b> · Check entries or count store</p>
                : <p className="db-stat-value es-trays">{store.value} <small className="after">{store.suffix}</small></p>}
            </div>
            <span className="db-chip tone-gold" aria-hidden="true"><Warehouse size={21} /></span>
          </div>
          <div className="db-stat-meta">
            {eggs.lastCount ? <span>Last count: {formatMoment(eggs.lastCount.at)} · {eggs.lastCount.by}</span> : <><span>Last count: none</span><span>Figure: estimate</span></>}
            {eggs.held > 0 && <span>Held back (not for sale): {formatEggs(eggs.held)}</span>}
          </div>
        </li>
        <li className="db-stat">
          <div className="db-stat-top">
            <div>
              <p className="db-stat-label">Collected today</p>
              <p className="db-stat-value">{good.value} <small className="after">{good.suffix}</small></p>
            </div>
            <span className="db-chip tone-green" aria-hidden="true"><Egg size={21} /></span>
          </div>
          <div className="db-stat-meta">
            {done.length > 0 ? <span>Recorded by: {[...new Set(eggs.collections.map((c) => c.enteredBy))].join(", ")}{broken > 0 && ` · Broken: ${broken}`}</span> : <span>Status: not recorded</span>}
            {done.length > 0 && perGroup && <button type="button" className="f-btn" disabled={!ready} onClick={onRecord}><Plus size={18} aria-hidden="true" /> Record another group</button>}
          </div>
        </li>
      </ul>
    </section>
  );
}
