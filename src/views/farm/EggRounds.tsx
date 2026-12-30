import { useState } from "react";
import { CheckCircle2, Plus, Sun, Sunset } from "lucide-react";
import { formatEggs } from "@shared/eggs";
import CollectEggs from "./CollectEggs";
import { SESSIONS, type EggsNow } from "./eggs-types";
import type { Flock } from "./flock-types";

const ROUNDS = [{ session: "morning", Icon: Sun }, { session: "afternoon", Icon: Sunset }] as const;

/** Today's two collections. A missing one has a button that opens the form for it. */
export default function EggRounds({ eggs, flock, onSaved }: { eggs: EggsNow; flock: Flock; onSaved: () => void }) {
  const [collecting, setCollecting] = useState<"morning" | "afternoon" | null>(null);
  return (
    <>
      <ul className="er" aria-label="Today's collections">
        {ROUNDS.map(({ session, Icon }) => {
          const rounds = eggs.collections.filter((c) => c.collection?.session === session).map((c) => c.collection!);
          const broken = rounds.reduce((n, c) => n + c.broken, 0);
          return (
            <li key={session} className={rounds.length ? "done" : ""}>
              <Icon size={22} aria-hidden="true" className="er-sun" />
              <p><span>{SESSIONS[session]}</span><b>{rounds.length ? formatEggs(rounds.reduce((n, c) => n + c.good, 0)) : "Not recorded yet"}</b>{broken > 0 && <small>{broken} broken</small>}</p>
              {rounds.length
                ? <CheckCircle2 size={22} aria-label="Recorded" className="er-ok" />
                : <button type="button" className="f-btn f-btn-icon" onClick={() => setCollecting(session)} aria-label={`Record ${session} eggs`}><Plus size={20} aria-hidden="true" /></button>}
            </li>
          );
        })}
      </ul>
      {collecting && <CollectEggs eggs={eggs} flock={flock} session={collecting} onClose={() => setCollecting(null)} onSaved={() => { setCollecting(null); onSaved(); }} />}
    </>
  );
}
