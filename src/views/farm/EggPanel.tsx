import { AlertTriangle, ClipboardCheck } from "lucide-react";
import { formatEggs, splitEggs } from "@shared/eggs";
import { formatMoment } from "@shared/time";
import EggActions from "./EggActions";
import EggRounds from "./EggRounds";
import TrayStacks from "./TrayStacks";
import type { EggsNow } from "./eggs-types";
import { count, type Flock } from "./flock-types";

/** The dashboard's egg card: the store as stacks of trays, today's two rounds (tap a missing one to record it), and the buttons. */
export default function EggPanel({ eggs, flock, onSaved }: { eggs: EggsNow; flock: Flock; onSaved: () => void }) {
  const { trays, loose } = splitEggs(Math.max(0, eggs.stock));
  return (
    <section className="sp" aria-label="Eggs">
      <div className="sp-top">
        <div className="sp-now">
          <p className="sp-label">In the store</p>
          {eggs.stock < 0
            ? <p className="sp-below"><b>{formatEggs(-eggs.stock)} below zero.</b> Something isn&apos;t entered yet. Enter it, or count the store.</p>
            : <p className="fe-stock"><span><b>{count(trays)}</b> {trays === 1 ? "tray" : "trays"}</span>{loose > 0 && <> <span>+ {loose} {loose === 1 ? "egg" : "eggs"}</span></>}</p>}
          {eggs.lastCount
            ? <p className="sp-count"><ClipboardCheck size={17} aria-hidden="true" /> <span>Counted {formatMoment(eggs.lastCount.at)} by {eggs.lastCount.by}</span></p>
            : <p className="sp-count warn"><AlertTriangle size={17} aria-hidden="true" /> <span>Not counted yet, so this may be wrong</span></p>}
          {eggs.held > 0 && <p className="sp-count"><span>{formatEggs(eggs.held)} more are held back and not for sale</span></p>}
        </div>
        <TrayStacks trays={trays} />
      </div>
      <EggRounds eggs={eggs} flock={flock} onSaved={onSaved} />
      <div className="sp-do"><EggActions eggs={eggs} flock={flock} onSaved={onSaved} /></div>
    </section>
  );
}
