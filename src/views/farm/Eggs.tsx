import { useState } from "react";
import { ClipboardCheck, PackageMinus, Plus } from "lucide-react";
import { farmDay } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { PageHeader } from "@/components/page/Page";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { useRecording } from "./dashboard-parts";
import EggLedger from "./EggLedger";
import EggTable, { useEggTable } from "./EggTable";
import EggToday from "./EggToday";
import GiftsWaiting from "./GiftsWaiting";
import HeldEggs from "./HeldEggs";
import type { EggDay, EggsNow } from "./eggs-types";
import type { Flock } from "./flock-types";

/** Today in two cards, then two tables: a row for each day, and the entries of the day that is chosen. */
export default function Eggs() {
  const { user } = useStaff();
  const manages = user?.role !== "worker";
  const [day, setDay] = useState(farmDay);
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const flock = useLoad<Flock>(farmApi, "/flock");
  const record = useLoad<EggDay>(farmApi, `/eggs/days/${day}`);
  // While another day loads, don't show the old day's figures under the new day's name.
  const shown = record.data?.day === day ? record : { ...record, data: null };
  const table = useEggTable();
  const changed = () => {
    void table.reload();
    void eggs.reload();
    void record.reload();
  };
  const form = useRecording({ eggs: eggs.data, flock: flock.data, onEggs: changed, onFlock: () => void flock.reload() });
  const openDay = (d: string) => {
    setDay(d);
    document.getElementById("egg-day")?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="fa db ep">
      <PageHeader title="Eggs collection" subtitle="Every day's trays: collected, gone out and in store." actions={
        <div className="db-actions">
          <button type="button" className="btn btn-primary" disabled={!form.ready} onClick={() => form.open("collect")}><Plus size={16} aria-hidden="true" /> Record collection</button>
          <button type="button" className="btn btn-ghost" disabled={!form.ready} onClick={() => form.open("out")}><PackageMinus size={16} aria-hidden="true" /> Broken, given or eaten</button>
          {manages && <button type="button" className="btn btn-ghost" disabled={!form.ready} onClick={() => form.open("count")}><ClipboardCheck size={16} aria-hidden="true" /> Count the store</button>}
        </div>
      } />
      <Loaded state={eggs}>
        {(e) => (
          <>
            <EggToday eggs={e} ready={form.ready} onRecord={() => form.open("collect")} />
            <div className="ep-asks">
              <HeldEggs held={e.held} holds={e.holds} onChanged={changed} />
              {manages && <GiftsWaiting gifts={e.giftsWaiting} onDone={changed} />}
            </div>
          </>
        )}
      </Loaded>
      <EggTable table={table} day={day} onOpen={openDay} />
      <EggLedger day={day} onDay={setDay} record={shown} canCancel={manages} onChanged={changed} />
      {form.form}
    </div>
  );
}
