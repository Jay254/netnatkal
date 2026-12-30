import { formatEggs, splitEggs } from "@shared/eggs";
import { formatMoment } from "@shared/time";
import EggActions from "./EggActions";
import EggRounds from "./EggRounds";
import type { EggsNow } from "./eggs-types";
import { count, type Flock } from "./flock-types";

/** One strip above the table: what is in the store, today's two collections, and the buttons. */
export default function EggStore({ eggs, flock, onSaved }: { eggs: EggsNow; flock: Flock; onSaved: () => void }) {
  const { trays, loose } = splitEggs(Math.max(0, eggs.stock));
  return (
    <section className="es" aria-label="Eggs">
      <div className="es-grid">
        <div className="es-now">
          <p className="es-label">In the store</p>
          {eggs.stock < 0
            ? <p className="es-below"><b>{formatEggs(-eggs.stock)} below zero.</b> Something isn&apos;t entered yet. Enter it, or count the store.</p>
            : <p className="es-trays"><b>{count(trays)}</b> {trays === 1 ? "tray" : "trays"}{loose > 0 && ` + ${loose} ${loose === 1 ? "egg" : "eggs"}`}</p>}
          <p>{eggs.lastCount ? `Counted ${formatMoment(eggs.lastCount.at)} by ${eggs.lastCount.by}` : <b>Not counted yet, so this may be wrong</b>}</p>
          {eggs.held > 0 && <p>{formatEggs(eggs.held)} more are held back and not for sale</p>}
        </div>
        <EggRounds eggs={eggs} flock={flock} onSaved={onSaved} />
      </div>
      <div className="es-do"><EggActions eggs={eggs} flock={flock} onSaved={onSaved} /></div>
    </section>
  );
}
