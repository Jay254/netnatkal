import { useState } from "react";
import { CheckCircle2, ChevronRight, Circle, Egg, Feather, FlaskConical, PencilLine } from "lucide-react";
import { toFarmInput } from "@shared/time";
import { Loaded } from "@/components/form/States";
import { useStaff } from "@/context/session";
import { useLoad } from "@/lib/useLoad";
import { Link } from "@/lib/router";
import { farmApi } from "@/services/api";
import { MiniCage } from "./CageMap";
import RecordEvent from "./RecordEvent";
import EggPanel from "./EggPanel";
import type { EggsNow } from "./eggs-types";
import GiftsWaiting from "./GiftsWaiting";
import { cellsOf, count, kes, type Flock } from "./flock-types";

type Checklist = { price: boolean; eggs: boolean; business: boolean; team: boolean; demoData: boolean };
type PriceNow = { current: { perCrate: number; perLooseEgg: number; effectiveFrom: string } | null };

function GetReady({ flock }: { flock: Flock }) {
  const checklist = useLoad<Checklist>(farmApi, "/settings/checklist");
  if (!checklist.data) return null;
  const { price, business, team, eggs, demoData } = checklist.data;
  const own = flock.groups.filter((g) => !g.demo);
  const steps = [
    { done: price, label: "Set the egg price", to: "/farm/settings" },
    { done: business, label: "Add the farm's phone and location", to: "/farm/settings" },
    { done: own.length > 0, label: "Add your flock groups", to: "/farm/flock" },
    { done: own.length > 0 && own.every((g) => g.birds > 0 && !g.provisional), label: "Count the birds in every group", to: "/farm/flock" },
    { done: eggs, label: "Count the eggs in the store", to: "/farm/eggs" },
    { done: team, label: "Add your staff", to: "/farm/staff" },
  ];
  const left = steps.filter((s) => !s.done).length;
  return (
    <>
      {left > 0 && (
        <section className="fa-card" aria-label="Get ready">
          <header className="fa-card-head"><h2>Get ready</h2><span className="f-tag f-tag-plain">{steps.length - left} of {steps.length} done</span></header>
          <ul className="fa-steps">
            {steps.map((s) => (
              <li key={s.label}>
                <Link to={s.to} className={s.done ? "done" : ""}>
                  {s.done ? <CheckCircle2 aria-label="Done" /> : <Circle aria-label="To do" />}<span>{s.label}</span><ChevronRight size={20} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {demoData && <p className="fa-demo"><FlaskConical size={20} aria-hidden="true" /> <span><b>Demo data is loaded.</b> Remove it before real work starts.</span></p>}
    </>
  );
}

function PriceCard({ owner }: { owner: boolean }) {
  const price = useLoad<PriceNow>(farmApi, "/settings/price");
  return (
    <section className="fa-card" aria-label="Egg price">
      <header className="fa-card-head"><h2>Egg price</h2>{owner && <Link to="/farm/settings" className="f-link">Change</Link>}</header>
      <Loaded state={price}>
        {({ current }) => current ? (
          <div className="fa-prices">
            <p><b>{kes(current.perCrate)}</b><span>a crate of 30</span></p>
            <p><b>{kes(current.perLooseEgg)}</b><span>one egg</span></p>
          </div>
        ) : <p className="fa-note">No price set yet.</p>}
      </Loaded>
    </section>
  );
}

/** The whole flock at a glance: the total, and a small drawing of each group that opens it. */
function FlockPanel({ flock }: { flock: Flock }) {
  const total = flock.groups.reduce((n, g) => n + g.birds, 0);
  const laying = flock.groups.reduce((n, g) => n + g.laying, 0);
  return (
    <section className="fa-panel" aria-label="Birds">
      <p className="fa-panel-total"><b>{count(total)}</b> birds on the farm</p>
      <p className="fa-panel-sub">
        <span><Egg size={18} aria-hidden="true" /> {count(laying)} laying</span>
        {flock.groups.some((g) => g.provisional) && <span><PencilLine size={17} aria-hidden="true" /> Some counts are not confirmed</span>}
      </p>
      {flock.groups.length > 0 ? (
        <ul>
          {flock.groups.map((g) => (
            <li key={g.id}>
              <Link to={`/farm/flock#${g.id}`}><MiniCage cells={cellsOf(g, flock.places)} /><span>{g.name}<b>{count(g.birds)}</b></span></Link>
            </li>
          ))}
        </ul>
      ) : <Link to="/farm/flock" className="f-btn">Open the flock page</Link>}
    </section>
  );
}

const hour = () => Number(toFarmInput().slice(11, 13));
const greeting = () => (hour() < 12 ? "Good morning" : hour() < 17 ? "Good afternoon" : "Good evening");

/** The first page after signing in. */
export default function Today() {
  const { user } = useStaff();
  const flock = useLoad<Flock>(farmApi, "/flock");
  const eggs = useLoad<EggsNow>(farmApi, "/eggs");
  const [recording, setRecording] = useState(false);
  if (!user) return null;
  const record = (
    <button type="button" className="fa-do" onClick={() => setRecording(true)}>
      <span className="fa-icon death"><Feather size={26} aria-hidden="true" /></span><span><b>Record dead birds</b><small>As soon as you find them</small></span><ChevronRight aria-hidden="true" />
    </button>
  );

  return (
    <div className="fa">
      <h2 className="fa-hello">{greeting()}, {user.name.split(" ")[0]}</h2>
      <Loaded state={flock}>
        {(data) => {
          const anyBirds = data.groups.some((g) => g.birds > 0);
          return (
            <>
              <div className="fa-today">
                <div className="fa-col">
                  <Loaded state={eggs}>{(e) => <><EggPanel eggs={e} flock={data} onSaved={() => void eggs.reload()} /><GiftsWaiting gifts={e.giftsWaiting} onDone={() => void eggs.reload()} /></>}</Loaded>
                  {anyBirds && record}
                </div>
                <div className="fa-col">
                  <FlockPanel flock={data} />
                  {user.role === "owner" && <GetReady flock={data} />}
                  {user.role !== "worker" && <PriceCard owner={user.role === "owner"} />}
                </div>
              </div>
              {recording && <RecordEvent flock={data} type="death" onClose={() => setRecording(false)} onSaved={() => { setRecording(false); void flock.reload(); }} />}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
