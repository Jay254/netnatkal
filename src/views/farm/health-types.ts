import type { Due, Rule } from "@shared/health";
import { daysBetween } from "@shared/health";
import type { GivingMethod, ProductKind } from "@shared/schemas";

export type Product = {
  id: string; name: string; kind: ProductKind; description: string | null; protects: string | null; method: GivingMethod | null; dose: string | null; storage: string | null; precautions: string | null;
  withdrawalDays: number | null; source: string | null; photoId: string | null; active: boolean; rules: (Rule & { note: string | null })[];
  approved: { at: string; by: string | null; vetName: string; vetDate: string } | null;
  /** What still has to be filled in before it can be approved. */
  missing: string[];
};
export type Batch = {
  id: string; name: string; groupId: string; group: string; hatchedOn: string | null; hatchGuess: boolean; arrivedOn: string | null; source: string | null; note: string | null; remindersFrom: string | null; active: boolean;
};
export type DueDose = Due & { productId: string; batchId: string; ruleId: string; note: string | null };
export type Treatment = {
  id: string; productId: string; product: string; batchId: string; batch: string; group: string; ruleId: string | null; birds: number; dose: string | null; method: GivingMethod | null;
  lotNumber: string | null; expiresOn: string | null; withdrawalDays: number | null; heldUntil: string | null; eggsApart: boolean; overrideReason: string | null; note: string | null; photoId: string | null;
  happenedAt: string; enteredAt: string; enteredBy: string; givenBy: string; voided: { by: string | null; reason: string | null } | null;
};
/** A withdrawal period that is running. `until` is empty when nobody knows how long it lasts. */
export type Hold = { id: string; product: string; groupId: string; group: string; until: string | null; eggsApart: boolean; lays: boolean };
export type HealthNow = {
  today: string; held: number; holds: Hold[]; vet: { name: string | null; phone: string | null };
  groups: { id: string; name: string; birds: number }[]; staff: { id: string; name: string }[];
  batches: Batch[]; products: Product[]; due: DueDose[]; treatments: Treatment[];
};

export const KIND: Record<ProductKind, string> = { vaccine: "Vaccine", medicine: "Medicine" };
export const METHOD: Record<GivingMethod, string> = {
  drinking_water: "In drinking water", eye_drop: "Drop in the eye", injection: "Injection", spray: "Spray", wing_stab: "Wing stab", feed: "Mixed in feed", other: "Another way",
};
export const photoUrl = (id: string) => `/api/farm/health/photos/${id}`;
export const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
export const withdrawalText = (n: number | null) => (n === null ? "Not known" : n === 0 ? "None: eggs can be sold" : `Don't sell eggs for ${days(n)}`);
export const ruleText = (r: Rule) =>
  [r.ageDays !== null && `At ${r.ageDays >= 14 && r.ageDays % 7 === 0 ? `${r.ageDays / 7} weeks` : days(r.ageDays)} old`, r.repeatDays !== null && `every ${days(r.repeatDays)}`].filter(Boolean).join(", then ").replace(/^e/, "E");

export function dueText(d: Due, today: string) {
  if (!d.day) return "";
  const left = daysBetween(today, d.day);
  return left < 0 ? `${days(-left)} late` : left === 0 ? "Due today" : left === 1 ? "Due tomorrow" : `Due in ${days(left)}`;
}
/** Doses somebody has to think about now: late, today, or within the week. */
export const dosesNow = (h: HealthNow) => h.due.filter((d) => d.state === "overdue" || d.state === "today" || d.state === "soon");
