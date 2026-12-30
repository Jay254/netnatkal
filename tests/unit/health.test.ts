import { describe, expect, it } from "vitest";
import { ageText, dueOf, ruleFor, warnings, withdrawalEnd } from "@shared/health";

const TODAY = "2026-06-15";
const batch = (hatchedOn: string | null = "2026-06-01", remindersFrom: string | null = "2026-01-01") => ({ name: "Pullets", hatchedOn, remindersFrom });
const once = { id: "once", ageDays: 21, repeatDays: null }; // due 22 June
const monthly = { id: "monthly", ageDays: null, repeatDays: 30 };
const gave = (day: string, ruleId: string | null = null) => ({ day, ruleId });

describe("when a dose is due", () => {
  it.each([["2026-06-14", "upcoming"], ["2026-06-15", "soon"], ["2026-06-21", "soon"], ["2026-06-22", "today"], ["2026-06-23", "overdue"], ["2026-08-01", "overdue"]])("on %s it is %s", (today, state) => {
    expect(dueOf(once, batch(), [], today)).toEqual({ state, day: "2026-06-22" });
  });
  it("is done once given, and nothing without reminders or a hatch date", () => {
    expect(dueOf(once, batch(), [gave("2026-06-20", "once")], TODAY).state).toBe("done");
    expect(dueOf(once, batch("2026-06-01", null), [], TODAY).state).toBe("off");
    expect(dueOf(once, batch(null), [], TODAY).state).toBe("no_age");
  });
  it("lets go of single doses from before reminders began", () => {
    expect(dueOf(once, batch("2025-01-01", TODAY), [], TODAY).state).toBe("skipped");
  });
  it("repeats from the last time it was given, whoever gave it for whatever reason", () => {
    expect(dueOf(monthly, batch(null, "2026-06-10"), [], TODAY)).toEqual({ state: "overdue", day: "2026-06-10" });
    expect(dueOf(monthly, batch(), [gave("2026-06-01"), gave("2026-05-01")], TODAY)).toEqual({ state: "upcoming", day: "2026-07-01" });
    expect(dueOf({ id: "both", ageDays: 7, repeatDays: 10 }, batch(), [], TODAY)).toEqual({ state: "overdue", day: "2026-06-08" });
  });
  it("counts a dose for the nearest time in the schedule that is still open", () => {
    const second = { id: "second", ageDays: 42, repeatDays: null };
    expect(ruleFor([once, second], batch(), [], "2026-06-22")).toBe("once");
    expect(ruleFor([once, second], batch(), [gave("2026-06-22", "once")], "2026-07-12")).toBe("second");
    expect(ruleFor([once, second], batch(), [], "2026-06-02")).toBeNull();
  });
});

describe("warnings before giving", () => {
  const check = (change: object = {}, product: object = {}) =>
    warnings({ product: { name: "Test A", kind: "vaccine", approved: true, rules: [once], ...product }, batch: batch(), given: [], day: "2026-06-22", expiresOn: "2027-01-01", ...change });
  it("has none for the right thing on the right day, and on the last day of its life", () => {
    expect(check()).toEqual([]);
    expect(check({ expiresOn: "2026-06-22" })).toEqual([]);
  });
  it.each<[string, object, object, RegExp]>([
    ["a draft", {}, { approved: false }, /draft/], ["expired", { expiresOn: "2026-06-21" }, {}, /expired on 21 Jun/], ["no expiry date", { expiresOn: null }, {}, /isn't known/],
    ["too early", { day: "2026-06-10" }, {}, /Too early.*22 Jun/], ["finished", { given: [gave("2026-06-20", "once")] }, {}, /already had every dose/],
    ["repeated too early", { given: [gave("2026-06-10")] }, { rules: [monthly] }, /Too early.*10 Jul/], ["no hatch date", { batch: batch(null) }, {}, /hatch date/], ["a vaccine without a schedule", {}, { rules: [] }, /no schedule/],
  ])("%s", (_name, change, product, says) => expect(check(change, product).join(" ")).toMatch(says));
  it("says when it was already given that day", () => {
    expect(check({ given: [gave("2026-06-22")] }, { kind: "medicine", rules: [] })).toEqual([expect.stringMatching(/already got it/)]);
    expect(check({}, { kind: "medicine", rules: [] })).toEqual([]);
  });
});

it("ends a withdrawal period after whole days, at midnight in Nairobi", () => {
  const given = new Date("2026-06-10T20:00:00+03:00");
  expect(withdrawalEnd(given, 3)).toEqual(new Date("2026-06-14T00:00:00+03:00"));
  expect(withdrawalEnd(given, 0)).toEqual(given);
  expect(withdrawalEnd(given, null)).toBeNull();
});
it("writes ages the way people say them", () => {
  expect([0, 1, 13, 14, 140].map(ageText)).toEqual(["0 days old", "1 day old", "13 days old", "2 weeks old", "20 weeks old"]);
});
