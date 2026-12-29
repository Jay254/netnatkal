import { describe, expect, it } from "vitest";
import { NotEnoughBirds, replay } from "@server/modules/flock/ledger";

type Entry = Parameters<typeof replay>[0][number];
const day = (d: number, hour = 8) => new Date(Date.UTC(2026, 11, d, hour));
const entry = (e: Partial<Entry> & Pick<Entry, "type">): Entry =>
  ({ placeId: "row1", toPlaceId: null, birds: null, provisional: false, laying: null, happenedAt: day(1), enteredAt: day(1), ...e });

describe("flock history", () => {
  it("adds up counts, arrivals, moves, deaths and culls", () => {
    const state = replay([
      entry({ type: "count", birds: 500 }),
      entry({ type: "arrival", birds: 50, happenedAt: day(2) }),
      entry({ type: "death", birds: 3, happenedAt: day(3) }),
      entry({ type: "cull", birds: 7, happenedAt: day(4) }),
      entry({ type: "move", birds: 40, toPlaceId: "row2", happenedAt: day(5) }),
    ]);
    expect(state.get("row1")!.birds).toBe(500);
    expect(state.get("row2")!.birds).toBe(40);
  });
  it("does not take a late-entered death off a count that already saw it", () => {
    const state = replay([
      entry({ type: "count", birds: 500, happenedAt: day(1) }),
      entry({ type: "count", birds: 495, happenedAt: day(5) }),
      entry({ type: "death", birds: 5, happenedAt: day(3), enteredAt: day(9) }),
    ]);
    expect(state.get("row1")!.birds).toBe(495);
  });
  it("never lets a place go below zero, even in the past", () => {
    expect(() => replay([entry({ type: "count", birds: 10 }), entry({ type: "death", birds: 11, happenedAt: day(2) })])).toThrow(NotEnoughBirds);
    expect(() => replay([entry({ type: "count", birds: 10, happenedAt: day(5) }), entry({ type: "death", birds: 1, happenedAt: day(2) })])).toThrow(NotEnoughBirds);
  });
  it("stays provisional until a confirmed count, and carries doubt with birds that move", () => {
    const provisional = entry({ type: "count", birds: 100, provisional: true });
    const moved = replay([provisional, entry({ type: "move", birds: 10, toPlaceId: "row2", happenedAt: day(2) })]);
    expect(moved.get("row2")!.provisional).toBe(true);
    expect(replay([provisional, entry({ type: "count", birds: 98, happenedAt: day(3) })]).get("row1")!.provisional).toBe(false);
  });
  it("keeps laying status per place and passes it on to an empty place", () => {
    const state = replay([
      entry({ type: "count", birds: 100 }),
      entry({ type: "status", laying: "laying", happenedAt: day(1, 9) }),
      entry({ type: "move", birds: 20, toPlaceId: "row2", happenedAt: day(2) }),
      entry({ type: "status", laying: "stopped", happenedAt: day(3) }),
    ]);
    expect(state.get("row1")!.laying).toBe("stopped");
    expect(state.get("row2")!.laying).toBe("laying");
  });
});
