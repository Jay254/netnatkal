import type { LayingStatus } from "@shared/schemas";

export type FarmPlace = { id: string; kind: "cage_row" | "floor_pen"; house: string; side: "left" | "right" | null; row: number | null; active: boolean; name: string };
export type PlaceBirds = FarmPlace & { birds: number; provisional: boolean; laying: LayingStatus | null; countedAt: string | null };
export type Group = { id: string; name: string; note: string | null; demo: boolean; birds: number; laying: number; provisional: boolean; places: PlaceBirds[] };
export type Flock = { groups: Group[]; places: FarmPlace[] };

export type EventType = "count" | "arrival" | "move" | "death" | "cull" | "status";
export type HistoryEvent = {
  id: string; type: EventType; birds: number | null; provisional: boolean; laying: LayingStatus | null; note: string | null;
  place: string; toPlace: string | null; happenedAt: string; enteredAt: string; enteredBy: string;
  voided: { at: string; by?: string; reason: string | null } | null;
};

export const LAYING_LABELS: Record<LayingStatus, string> = { not_laying: "Not laying yet", laying: "Laying", stopped: "Stopped laying" };
export const count = (n: number) => n.toLocaleString("en-KE");
export const birds = (n: number) => `${count(n)} ${n === 1 ? "bird" : "birds"}`;
export const kes = (n: number) => `KES\u00a0${count(n)}`;

/** A place as one group sees it: 0 birds where it has none. */
export type Cell = FarmPlace & { birds: number; provisional: boolean; laying: LayingStatus | null };

/** Every place in use in the houses where this group lives, including the ones it left empty. */
export function cellsOf(group: Group, places: FarmPlace[]): Cell[] {
  const houses = new Set(group.places.map((p) => p.house));
  return places
    .filter((p) => houses.has(p.house) && (p.active || group.places.some((g) => g.id === p.id && g.birds > 0)))
    .map((p) => group.places.find((g) => g.id === p.id) ?? { ...p, birds: 0, provisional: false, laying: null });
}
