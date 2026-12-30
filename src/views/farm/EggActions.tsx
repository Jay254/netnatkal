import { useState } from "react";
import { ClipboardCheck, PackageMinus, Plus } from "lucide-react";
import { useStaff } from "@/context/session";
import CollectEggs from "./CollectEggs";
import CountStore from "./CountStore";
import EggsOut from "./EggsOut";
import type { EggsNow } from "./eggs-types";
import type { Flock } from "./flock-types";

/** The three things people do with eggs, each with its form. */
export default function EggActions({ eggs, flock, onSaved }: { eggs: EggsNow; flock: Flock; onSaved: () => void }) {
  const { user } = useStaff();
  const [open, setOpen] = useState<"collect" | "out" | "count" | null>(null);
  const close = () => setOpen(null);
  const saved = () => {
    close();
    onSaved();
  };
  return (
    <>
      <button type="button" className="f-btn f-btn-huge fe-main" onClick={() => setOpen("collect")}><Plus size={22} aria-hidden="true" /> Record collection</button>
      <div className="f-actions">
        <button type="button" className="f-btn fe-ghost" onClick={() => setOpen("out")}><PackageMinus size={19} aria-hidden="true" /> Broken, given or eaten</button>
        {user?.role !== "worker" && <button type="button" className="f-btn fe-ghost" onClick={() => setOpen("count")}><ClipboardCheck size={19} aria-hidden="true" /> Count the store</button>}
      </div>
      {open === "collect" && <CollectEggs eggs={eggs} flock={flock} onClose={close} onSaved={saved} />}
      {open === "out" && <EggsOut eggs={eggs} onClose={close} onSaved={saved} />}
      {open === "count" && <CountStore eggs={eggs} onClose={close} onSaved={saved} />}
    </>
  );
}
