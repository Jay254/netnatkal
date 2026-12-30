import { History } from "lucide-react";
import { formatMoment } from "@shared/time";
import Sheet from "@/components/form/Sheet";
import { Blank, Loaded } from "@/components/form/States";
import { useLoad } from "@/lib/useLoad";
import { farmApi } from "@/services/api";
import { NotConfirmed } from "./Badges";
import CancelEntry from "./CancelEntry";
import { birds, LAYING_LABELS, type Group, type HistoryEvent } from "./flock-types";

function describe(e: HistoryEvent): string {
  const n = birds(e.birds ?? 0);
  switch (e.type) {
    case "count": return `Counted ${n}`;
    case "arrival": return `${n} arrived`;
    case "move": return `${n} moved to ${e.toPlace}`;
    case "death": return `${n} died`;
    case "cull": return `${n} taken out`;
    case "status": return e.laying ? LAYING_LABELS[e.laying] : "Laying changed";
  }
}

export default function GroupHistory({ group, canCancel, onClose, onChanged }: { group: Group; canCancel: boolean; onClose: () => void; onChanged: () => void }) {
  const history = useLoad<{ events: HistoryEvent[] }>(farmApi, `/flock/groups/${group.id}/history`);
  return (
    <Sheet icon={History} title={`${group.name}: history`} onClose={onClose}>
      <Loaded state={history}>
        {({ events }) => events.length === 0 ? <Blank icon={History} title="Nothing recorded yet" /> : (
          <ol className="fa-history">
            {events.map((e) => (
              <li key={e.id} className={e.voided ? "off" : ""}>
                <p className="fa-what"><b>{describe(e)}</b> {e.provisional && <NotConfirmed />}</p>
                <p>{e.place}</p>
                {e.note && <p>“{e.note}”</p>}
                <p className="fa-small">{formatMoment(e.happenedAt)}. Entered by {e.enteredBy}{Math.abs(+new Date(e.enteredAt) - +new Date(e.happenedAt)) > 3_600_000 && ` on ${formatMoment(e.enteredAt)}`}</p>
                {e.voided
                  ? <p className="fa-small"><b>Cancelled</b>{e.voided.by && ` by ${e.voided.by}`}: {e.voided.reason}</p>
                  : canCancel && <CancelEntry url={`/flock/events/${e.id}/void`} onDone={() => { void history.reload(); onChanged(); }} />}
              </li>
            ))}
          </ol>
        )}
      </Loaded>
    </Sheet>
  );
}
