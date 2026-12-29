import type { FlockEvent, Laying } from '@prisma/client';
import { HttpError } from '@server/lib/http';

export type PlaceState = { birds: number; provisional: boolean; laying: Laying | null; countedAt: Date | null };
type Entry = Pick<FlockEvent, 'type' | 'placeId' | 'toPlaceId' | 'birds' | 'provisional' | 'laying' | 'happenedAt' | 'enteredAt'>;

const byTime = (a: Entry, b: Entry) => a.happenedAt.getTime() - b.happenedAt.getTime() || a.enteredAt.getTime() - b.enteredAt.getTime();

/**
 * Works out where one group's birds are by replaying its history (without voided entries).
 *
 * A count is what someone saw, so it replaces the running figure. A death entered late but dated before a count
 * is therefore already part of that count and doesn't come off twice.
 */
export function replay(events: Entry[]): Map<string, PlaceState> {
  const places = new Map<string, PlaceState>();
  const at = (id: string) => {
    let state = places.get(id);
    if (!state) places.set(id, (state = { birds: 0, provisional: false, laying: null, countedAt: null }));
    return state;
  };

  for (const e of [...events].sort(byTime)) {
    const here = at(e.placeId);
    const birds = e.birds ?? 0;
    if (e.type === 'status') here.laying = e.laying;
    else if (e.type === 'count') Object.assign(here, { birds, provisional: e.provisional, countedAt: e.happenedAt });
    else if (e.type === 'arrival') here.birds += birds;
    else {
      if (birds > here.birds) throw new NotEnoughBirds(here.birds);
      here.birds -= birds;
      if (e.type === 'move') {
        const there = at(e.toPlaceId!);
        // Birds keep laying (or not) when they move into a place that had no status of its own.
        if (there.birds === 0) there.laying = here.laying;
        there.birds += birds;
        there.provisional ||= here.provisional;
      }
    }
  }
  return places;
}

export class NotEnoughBirds extends HttpError {
  constructor(public available: number) {
    super(409, `The record shows only ${available.toLocaleString('en-KE')} birds there at that time. If that is wrong, record a new head count first.`, 'birds');
  }
}
