import { useDeferredValue, useState } from "react";
import { Activity as Pulse } from "lucide-react";
import { SelectField } from "@/components/form/Fields";
import { Blank, Loaded } from "@/components/form/States";
import { PageHeader, Segmented } from "@/components/page/Page";
import { useLoad } from "@/lib/useLoad";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { ActivityList, type Activity as Log } from "./ActivityList";
import { DayRange, Find, useDays } from "./parts";

const PAGE = 100;
type Kind = "changes" | "signins" | "all";

/** Who did what, all of it. Nothing here can be changed or deleted. Sign-ins are kept apart so the changes stand out. */
export default function Activity() {
  const [find, setFind] = useState("");
  const [kind, setKind] = useState<Kind>("changes");
  const [who, setWho] = useState("");
  const range = useDays("7");
  const asked = useDeferredValue(find.trim());
  const query = new URLSearchParams({ find: asked, kind, who, from: range.days.from, to: range.days.to }).toString();
  const log = useLoad<Log>(farmApi, `/settings/activity?${query}`);
  // The people list comes with the first page; keep the last one while another search loads.
  const [people, setPeople] = useState<string[]>([]);
  if (log.data?.people && log.data.people.join() !== people.join()) setPeople(log.data.people);
  // Older entries belong to one search; another search starts again.
  const [older, setOlder] = useState<{ query: string; events: Log["events"]; end: boolean }>({ query, events: [], end: false });
  const more = older.query === query ? older : { query, events: [], end: false };
  return (
    <div className="fa">
      <PageHeader title="Activity" subtitle="All changes · Newest first · Can't be edited" />
      <DayRange state={range} />
      <Loaded state={log}>
        {({ events }) => {
          const all = [...events, ...more.events];
          const load = async () => {
            try {
              const { data } = await farmApi.get<Log>(`/settings/activity?${query}&before=${encodeURIComponent(all.at(-1)!.at)}`);
              setOlder({ query, events: [...more.events, ...data.events], end: data.events.length < PAGE });
            } catch (err) {
              toast.error(errorMessage(err));
            }
          };
          const filtered = Boolean(asked || who);
          return (
            <div className="dt ac">
              <div className="al-filters">
                <Segmented label="Kind of entry" value={kind} onChange={setKind} options={[{ value: "changes", label: "Changes" }, { value: "signins", label: "Sign-ins" }, { value: "all", label: "All" }]} />
                <SelectField label="Person" value={who} onChange={setWho}><option value="">Everyone</option>{people.map((p) => <option key={p} value={p}>{p}</option>)}</SelectField>
                <Find value={find} onChange={setFind} placeholder="Search person, action or detail" />
              </div>
              {all.length === 0 ? <Blank icon={Pulse} title={filtered ? "No results" : "No activity for these days"} /> : <ActivityList events={all} label="Activity" />}
              {events.length === PAGE && !more.end && <div className="al-more-row"><button type="button" className="f-btn" onClick={() => void load()}>Show older</button><span className="fa-note">Shown: {all.length}</span></div>}
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}
