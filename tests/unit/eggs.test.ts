import { describe, expect, it } from "vitest";
import { eggValue, formatEggs, modeOn, splitEggs, toEggs } from "@shared/eggs";
import { addDays, dayStart, farmDay, sessionAt } from "@shared/time";
import { replay } from "@server/modules/eggs/ledger";

describe("crates and eggs", () => {
  it("converts both ways without losing an egg", () => {
    for (let eggs = 0; eggs < 200; eggs++) {
      const { crates, loose } = splitEggs(eggs);
      expect(loose).toBeLessThan(30);
      expect(toEggs(crates, loose)).toBe(eggs);
    }
    expect(toEggs(52, 14)).toBe(1574);
  });
  it.each([[1574, "52 crates + 14 eggs"], [30, "1 crate"], [31, "1 crate + 1 egg"], [0, "0 eggs"], [29, "29 eggs"], [36_000, "1,200 crates"], [-31, "minus 1 crate + 1 egg"], [-8, "-8 eggs"], [-60, "-2 crates"]])("says %i as %s", (eggs, words) => {
    expect(formatEggs(eggs)).toBe(words);
  });
  it("values full crates and loose eggs at their own prices, in whole shillings", () => {
    expect(eggValue(74, { perCrate: 430, perLooseEgg: 15 })).toBe(2 * 430 + 14 * 15);
  });
});

describe("days and counting", () => {
  it("knows the farm's day, not the server's", () => {
    expect(farmDay(dayStart("2026-12-29"))).toBe("2026-12-29");
    expect(farmDay(new Date(dayStart("2026-12-29").getTime() - 1))).toBe("2026-12-28");
    expect([addDays("2026-12-31", 1), addDays("2027-03-01", -1)]).toEqual(["2027-01-01", "2027-02-28"]);
    expect([sessionAt(new Date("2026-12-29T09:59:00Z")), sessionAt(new Date("2026-12-29T10:00:00Z"))]).toEqual(["morning", "afternoon"]);
  });
  it("uses the counting mode of the day itself", () => {
    const changes = [{ mode: "per_group", fromDate: "2027-01-10" }, { mode: "whole_farm", fromDate: "2027-02-01" }] as const;
    expect(["2027-01-09", "2027-01-10", "2027-01-31", "2027-02-01"].map((d) => modeOn(d, changes))).toEqual(["whole_farm", "per_group", "per_group", "whole_farm"]);
  });
});

describe("egg ledger", () => {
  const line = (type: "collected" | "broken" | "gift" | "home_use", eggs: number) => ({ id: type, type, eggs, counted: null });
  const counted = (n: number) => ({ id: "count", type: "count" as const, eggs: null, counted: n });
  it("closing is opening plus what came in, minus what went out, plus or minus count differences", () => {
    const steps = replay([line("collected", 1574), line("broken", -8), line("gift", -30), counted(1700), line("home_use", -10)], 200);
    expect(steps.map((s) => s.balance)).toEqual([1774, 1766, 1736, 1700, 1690]);
    expect(steps[3].difference).toBe(-36);
    const moved = steps.reduce((n, s) => n + (s.line.eggs ?? s.difference!), 0);
    expect(200 + moved).toBe(1690);
  });
});
