import { useDeferredValue, useState } from "react";
import { Activity as Pulse } from "lucide-react";
import { Blank, Loaded } from "@/components/form/States";
import { PageHeader } from "@/components/page/Page";
import { useLoad } from "@/lib/useLoad";
import { errorMessage, farmApi } from "@/services/api";
import { toast } from "@/services/toast";
import { Find } from "./parts";
import { ActivityList, type Activity as Log } from "./Settings";

const PAGE = 100;

/** Who did what, all of it. Nothing here can be changed or deleted. */
export default function Activity() {
  const [find, setFind] = useState("");
  const asked = useDeferredValue(find.trim());
  const query = `find=${encodeURIComponent(asked)}`;
  const log = useLoad<Log>(farmApi, `/settings/activity?${query}`);
  // Older entries belong to one search; another search starts again.
  const [older, setOlder] = useState<{ query: string; events: Log["events"]; end: boolean }>({ query, events: [], end: false });
  const more = older.query === query ? older : { query, events: [], end: false };
  return (
    <div className="fa">
      <PageHeader title="Activity" subtitle="Every change anyone made, newest first." />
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
          return (
            <div className="dt ac">
              <Find value={find} onChange={setFind} placeholder="Find a person or a change" />
              {all.length === 0 ? <Blank icon={Pulse} title="Nothing found" /> : <ActivityList events={all} />}
              {events.length === PAGE && !more.end && <button type="button" className="f-btn" onClick={() => void load()}>Show older</button>}
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}
