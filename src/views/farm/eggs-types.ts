import type { CountMode } from "@shared/eggs";
import type { Hold } from "./health-types";

export type EggType = "collected" | "broken" | "gift" | "home_use" | "sold" | "returned" | "count" | "held" | "released" | "thrown_away";
export type EggEntry = {
  id: string; type: EggType; eggs: number | null; counted: number | null; held: number | null; treatment: string | null; reason: string | null; note: string | null; demo: boolean;
  happenedAt: string; enteredAt: string; enteredBy: string;
  collection: { session: "morning" | "afternoon"; good: number; broken: number; group: string | null; place: string | null; collectedBy: string | null } | null;
  /** `value` is left out for workers. */
  gift: { recipient: string; approval: "pending" | "approved" | "declined"; approvedBy: string | null; approvalNote: string | null; value?: number | null } | null;
  /** Sold and returned only. */
  sale: { customerName: string; number: number | null } | null;
  overrideReason: string | null;
  voided: { at: string; by?: string; reason: string | null } | null;
};
export type EggsNow = {
  day: string; stock: number; held: number; holds: Hold[]; layingBirds: number;
  modes: { mode: CountMode; fromDate: string }[];
  collectors: { id: string; name: string }[];
  collections: EggEntry[];
  lastCount: { at: string; by: string } | null;
  giftsWaiting: EggEntry[];
};
export type EggDay = {
  day: string; opening: number; collected: number; collectedHeld: number; held: number; released: number; thrownAway: number; brokenAtCollection: number; broken: number; gifts: number; homeUse: number; sold: number; returned: number;
  openingStock: number; difference: number; closing: number;
  entries: (EggEntry & { balance: number | null; difference: number | null; isOpening: boolean })[];
};
/** `corrections`: store counts, and eggs moved to or from the held pile. */
export type EggRow = { day: string; opening: number; morning: number; afternoon: number; held: number; broken: number; sold: number; given: number; corrections: number; closing: number };
export type EggTableData = { from: string; to: string; days: EggRow[] };
export const SESSIONS = { morning: "Morning", afternoon: "Afternoon" } as const;
