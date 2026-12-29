import type { CountMode } from "@shared/eggs";

export type EggType = "collected" | "broken" | "gift" | "home_use" | "count";
export type EggEntry = {
  id: string; type: EggType; eggs: number | null; counted: number | null; reason: string | null; note: string | null; demo: boolean;
  happenedAt: string; enteredAt: string; enteredBy: string;
  collection: { session: "morning" | "afternoon"; good: number; broken: number; group: string | null; place: string | null; collectedBy: string | null } | null;
  /** `value` is left out for workers. */
  gift: { recipient: string; approval: "pending" | "approved" | "declined"; approvedBy: string | null; approvalNote: string | null; value?: number | null } | null;
  overrideReason: string | null;
  voided: { at: string; by?: string; reason: string | null } | null;
};
export type EggsNow = {
  day: string; stock: number; layingBirds: number;
  modes: { mode: CountMode; fromDate: string }[];
  collectors: { id: string; name: string }[];
  collections: EggEntry[];
  lastCount: { at: string; by: string } | null;
  giftsWaiting: EggEntry[];
};
export type EggDay = {
  day: string; opening: number; collected: number; brokenAtCollection: number; broken: number; gifts: number; homeUse: number;
  openingStock: number; difference: number; closing: number;
  entries: (EggEntry & { balance: number | null; difference: number | null; isOpening: boolean })[];
};
export const SESSIONS = { morning: "Morning", afternoon: "Afternoon" } as const;
