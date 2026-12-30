import { addDays, dayStart, farmDay } from "./time";

/* When vaccines and medicines are due, and what to warn about before giving one. Days are YYYY-MM-DD, farm time. */

/** Reminders start this many days ahead. */
export const REMIND_DAYS = 7;

export type Rule = { id: string; ageDays: number | null; repeatDays: number | null };
export type BatchDates = { hatchedOn: string | null; remindersFrom: string | null };
/** One time this product was given to this batch. */
export type Given = { ruleId: string | null; day: string };

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
export const ageInDays = (hatchedOn: string, on = farmDay()) => daysBetween(hatchedOn, on);
export function ageText(days: number) {
  if (days < 0) return "Not hatched yet";
  const [n, unit] = days < 14 ? [days, "day"] : [Math.floor(days / 7), "week"];
  return `${n} ${unit}${n === 1 ? "" : "s"} old`;
}

export type Due = {
  state: "off" | "no_age" | "done" | "skipped" | "upcoming" | "soon" | "today" | "overdue";
  day: string | null;
};

/** The day the next dose falls on by the rule alone, or null when it is done or can't be known. */
function nextDay(rule: Rule, batch: BatchDates, given: Given[]): { day: string | null; done?: boolean } {
  const byAge = rule.ageDays !== null && batch.hatchedOn ? addDays(batch.hatchedOn, rule.ageDays) : null;
  if (rule.repeatDays === null) return given.some((g) => g.ruleId === rule.id) ? { day: null, done: true } : { day: byAge };
  const last = given.reduce<string | null>((a, g) => (!a || g.day > a ? g.day : a), null);
  if (last) return { day: addDays(last, rule.repeatDays) };
  return { day: rule.ageDays === null ? batch.remindersFrom : byAge };
}

/** Where one rule stands for one batch. `given`: every time this product was given to it. */
export function dueOf(rule: Rule, batch: BatchDates, given: Given[], today = farmDay()): Due {
  const next = nextDay(rule, batch, given);
  if (next.done) return { state: "done", day: null };
  if (!batch.remindersFrom) return { state: "off", day: next.day };
  if (!next.day) return { state: "no_age", day: null };
  let { day } = next;
  if (day < batch.remindersFrom) {
    // Nobody wrote down what happened before reminders began. A single dose is let go; a repeated one starts now.
    if (rule.repeatDays === null) return { state: "skipped", day };
    day = batch.remindersFrom;
  }
  const left = daysBetween(today, day);
  return { state: left < 0 ? "overdue" : left === 0 ? "today" : left <= REMIND_DAYS ? "soon" : "upcoming", day };
}

/** The dose of the schedule this counts as: the nearest one still open that is due by about now. */
export function ruleFor(rules: Rule[], batch: BatchDates, given: Given[], day: string): string | null {
  let best: { id: string; far: number } | null = null;
  for (const r of rules) {
    const due = nextDay(r, batch, given).day;
    if (!due || daysBetween(day, due) > REMIND_DAYS) continue;
    const far = Math.abs(daysBetween(day, due));
    if (!best || far < best.far) best = { id: r.id, far };
  }
  return best?.id ?? null;
}

const shortDay = (day: string) => dayStart(day).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric" });

/** Reasons to stop before giving it. None of them can be passed without the owner's or manager's reason. */
export function warnings({ product, batch, given, day, expiresOn }: {
  product: { name: string; kind: "vaccine" | "medicine"; approved: boolean; rules: Rule[] };
  batch: BatchDates & { name: string }; given: Given[]; day: string; expiresOn: string | null;
}): string[] {
  const found: string[] = [];
  if (!product.approved) found.push(`${product.name} is a draft. No vet has checked its dose and withdrawal period.`);
  if (!expiresOn) found.push("The expiry date isn't known.");
  else if (expiresOn < day) found.push(`It expired on ${shortDay(expiresOn)}.`);
  if (given.some((g) => g.day === day)) found.push(`${batch.name} already got it on this day.`);
  if (product.rules.length) {
    const next = product.rules.map((r) => nextDay(r, batch, given));
    const days = next.flatMap((n) => (n.day ? [n.day] : [])).sort();
    if (days.length) {
      if (days[0] > day) found.push(`Too early for ${batch.name}: it is due on ${shortDay(days[0])}.`);
    } else if (next.every((n) => n.done)) found.push(`${batch.name} already had every dose in the schedule.`);
    else if (!batch.hatchedOn) found.push(`The hatch date of ${batch.name} isn't known, so the timing can't be checked.`);
  } else if (product.kind === "vaccine") found.push(`${product.name} has no schedule, so the timing can't be checked.`);
  return found;
}

/**
 * The moment eggs may be sold again: null when the withdrawal period isn't known.
 * Whole days after the day it was given, so eggs of the last day are still held.
 */
export function withdrawalEnd(givenAt: Date, days: number | null): Date | null {
  if (days === null) return null;
  return days === 0 ? givenAt : dayStart(addDays(farmDay(givenAt), days + 1));
}
