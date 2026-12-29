import { useState } from "react";
import { ClipboardCheck, PackageMinus, Plus } from "lucide-react";
import { formatEggs, splitEggs } from "@shared/eggs";
import { formatMoment } from "@shared/time";
import { useStaff } from "@/context/session";
import CollectEggs from "./CollectEggs";
import CountStore from "./CountStore";
import EggsOut from "./EggsOut";
import { SESSIONS, type EggsNow } from "./eggs-types";
import type { Flock } from "./flock-types";

/** Eggs in the store, today's rounds, and the buttons that change them. On the first page and the Eggs page. */
export default function EggPanel({ eggs, flock, onSaved }: { eggs: EggsNow; flock: Flock; onSaved: () => void }) {
  const { user } = useStaff();
  const [open, setOpen] = useState<"collect" | "out" | "count" | null>(null);
  const close = () => setOpen(null);
  const saved = () => {
    close();
    onSaved();
  };
  const { crates, loose } = splitEggs(Math.max(0, eggs.stock));
  const rounds = (["morning", "afternoon"] as const).map((session) => {
    const entries = eggs.collections.filter((c) => c.collection?.session === session);
    return { session, entries, good: entries.reduce((n, c) => n + c.collection!.good, 0), broken: entries.reduce((n, c) => n + c.collection!.broken, 0) };
  });

  return (
    <section className="fe" aria-label="Eggs">
      <p className="fe-label">In the store</p>
      {eggs.stock < 0
        ? <p className="fe-below"><b>{formatEggs(-eggs.stock)} below zero.</b> Something isn&apos;t entered yet. Enter it, or count the store.</p>
        : <p className="fe-stock"><span><b>{crates.toLocaleString("en-KE")}</b> {crates === 1 ? "crate" : "crates"}</span> <span><b>+ {loose}</b> {loose === 1 ? "egg" : "eggs"}</span></p>}
      <p className="fe-counted">{eggs.lastCount ? `Last counted ${formatMoment(eggs.lastCount.at)} by ${eggs.lastCount.by}` : "Not counted yet, so this may be wrong"}</p>
      <ul className="fe-rounds">
        {rounds.map((r) => (
          <li key={r.session}>
            <span>{SESSIONS[r.session]}</span>
            {r.entries.length ? <b>{formatEggs(r.good)}</b> : <em>Not recorded yet</em>}
            {r.broken > 0 && <small>{r.broken} broken</small>}
          </li>
        ))}
      </ul>
      <button type="button" className="f-btn f-btn-huge fe-main" onClick={() => setOpen("collect")}><Plus size={24} aria-hidden="true" /> Record collection</button>
      <div className="f-actions">
        <button type="button" className="f-btn" onClick={() => setOpen("out")}><PackageMinus size={20} aria-hidden="true" /> Broken, given or eaten</button>
        {user?.role !== "worker" && <button type="button" className="f-btn" onClick={() => setOpen("count")}><ClipboardCheck size={20} aria-hidden="true" /> Count the store</button>}
      </div>
      {open === "collect" && <CollectEggs eggs={eggs} flock={flock} onClose={close} onSaved={saved} />}
      {open === "out" && <EggsOut eggs={eggs} onClose={close} onSaved={saved} />}
      {open === "count" && <CountStore eggs={eggs} onClose={close} onSaved={saved} />}
    </section>
  );
}
