import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, farmDay } from "@shared/time";
import { emptyDatabase, makeApp, prisma, staffClient, uuid } from "./helpers";

type Staff = Awaited<ReturnType<typeof staffClient>>;
type Entry = Record<string, unknown>;
let app: FastifyInstance;
let owner: Staff, manager: Staff, worker: Staff;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => {
  await emptyDatabase();
  [owner, manager, worker] = await Promise.all([staffClient(app, "owner"), staffClient(app, "manager"), staffClient(app, "worker")]);
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const E = "/api/farm/eggs";
/** Noon two days ago plus some minutes: a day that is over, so the tests don't depend on the time they run. */
const DAY = addDays(farmDay(), -2);
const at = (minutes: number, day = DAY) => new Date(Date.parse(`${day}T12:00:00+03:00`) + minutes * 60_000).toISOString();

const collect = (who: Staff, good: number, minutes: number, more: Entry = {}) => who.send("POST", `${E}/collections`, { id: uuid(), good, broken: 0, happenedAt: at(minutes), ...more });
const out = (who: Staff, type: string, eggs: number, minutes: number, more: Entry = {}) =>
  who.send("POST", `${E}/out`, { id: uuid(), type, eggs, reason: "Dropped", happenedAt: at(minutes), ...(type === "gift" && { recipient: "Mama Njeri" }), ...more });
const countStore = (who: Staff, counted: number, minutes: number, more: Entry = {}) => who.send("POST", `${E}/counts`, { id: uuid(), counted, happenedAt: at(minutes), ...more });
const stock = async () => (await worker.send("GET", E)).body.stock;
const theDay = async (who = manager, day = DAY) => (await who.send("GET", `${E}/days/${day}`)).body;

describe("collections", () => {
  it("puts good eggs in the store; eggs broken at collection never enter it", async () => {
    expect((await collect(worker, 1574, 0, { broken: 12 })).status).toBe(201);
    expect(await stock()).toBe(1574);
    expect(await theDay()).toMatchObject({ collected: 1574, brokenAtCollection: 12, broken: 0, closing: 1574 });
  });
  it("saves an entry once however often the phone sends it, and says when the details differ", async () => {
    const id = uuid();
    const sent = await Promise.all([1, 2, 3].map(() => collect(worker, 300, 0, { id })));
    expect(sent.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(await stock()).toBe(300);
    expect((await collect(worker, 330, 0, { id })).status).toBe(409);
    expect((await collect(manager, 300, 0, { id })).status).toBe(409);
    expect(await stock()).toBe(300);
  });
  it("keeps who collected apart from who typed it in", async () => {
    await collect(manager, 60, 0, { collectedById: worker.staff.id });
    const [entry] = (await theDay()).entries;
    expect([entry.enteredBy, entry.collection.collectedBy]).toEqual(["Test manager", "Test worker"]);
  });
  it("refuses empty, broken-up and impossible numbers", async () => {
    for (const bad of [{ good: 0 }, { good: 10.5 }, { good: -1 }, { good: 40_000 }, { happenedAt: at(0, addDays(farmDay(), 3)) }]) {
      expect((await collect(worker, 30, 0, bad)).status, JSON.stringify(bad)).toBe(422);
    }
    expect(await stock()).toBe(0);
  });
  it("takes one collection a day, until a wrong one is cancelled", async () => {
    const { body } = await collect(worker, 600, 0);
    const again = await collect(manager, 300, 240);
    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/already recorded: 20 trays by Test worker\. They are collected once a day/);
    // Two phones at once: one gets in.
    const next = { happenedAt: at(0, addDays(DAY, 1)) };
    expect((await Promise.all([collect(worker, 90, 0, next), collect(manager, 90, 0, next)])).map((r) => r.status).sort()).toEqual([201, 409]);
    await manager.send("POST", `${E}/${body.id}/void`, { reason: "Wrong number" });
    expect((await collect(worker, 630, 0)).status).toBe(201);
    expect(await stock()).toBe(720);
  });
  it("takes one a day for each group, or for each of its rows", async () => {
    const groups = [];
    for (const name of ["Group A", "Group B"]) groups.push((await owner.send("POST", "/api/farm/flock/groups", { name })).body.id);
    const rows = [];
    for (const number of [1, 2]) rows.push((await prisma.place.create({ data: { kind: "floor_pen", house: `Pen ${number}` } })).id);
    await owner.send("POST", "/api/farm/settings/counting", { mode: "per_group", fromDate: farmDay() });
    const now = (groupId: string, placeId?: string) => collect(worker, 60, 0, { happenedAt: new Date().toISOString(), groupId, placeId });
    expect((await now(groups[0])).status).toBe(201);
    expect((await now(groups[0])).body.message).toContain("The eggs of Group A");
    expect((await now(groups[0], rows[0])).status).toBe(409);
    expect((await now(groups[1], rows[0])).status).toBe(201);
    expect((await now(groups[1], rows[1])).status).toBe(201);
    expect((await now(groups[1], rows[1])).status).toBe(409);
    expect((await now(groups[1])).status).toBe(409);
  });
});

describe("counting mode", () => {
  it("never accepts a group while the whole farm is counted together, and needs one when groups are", async () => {
    const { body: group } = await owner.send("POST", "/api/farm/flock/groups", { name: "Group A" });
    const today = farmDay();
    const now = { happenedAt: new Date().toISOString() };
    expect((await collect(worker, 300, 0, { groupId: group.id })).body.field).toBe("groupId");
    expect((await owner.send("POST", "/api/farm/settings/counting", { mode: "per_group", fromDate: today })).status).toBe(201);
    expect((await collect(worker, 300, 0, now)).body.field).toBe("groupId");
    expect((await collect(worker, 300, 0, { ...now, groupId: group.id })).status).toBe(201);
    // An older day is still a whole-farm day.
    expect((await collect(worker, 300, 0)).status).toBe(201);
    expect((await collect(worker, 300, 0, { groupId: group.id })).status).toBe(422);
  });
  it("can't change for a day that already has eggs", async () => {
    await collect(worker, 300, 0, { happenedAt: new Date().toISOString() });
    const change = (fromDate: string) => owner.send("POST", "/api/farm/settings/counting", { mode: "per_group", fromDate });
    expect((await change(farmDay())).status).toBe(409);
    expect((await change(addDays(farmDay(), 1))).status).toBe(201);
  });
});

describe("eggs leaving the store", () => {
  it("takes them out of stock with the reason", async () => {
    await collect(worker, 100, 0);
    await out(worker, "broken", 5, 1);
    await out(worker, "home_use", 10, 2, { reason: "Eaten at the farm" });
    await out(manager, "gift", 30, 3, { reason: "Family" });
    expect(await theDay()).toMatchObject({ opening: 0, collected: 100, broken: 5, homeUse: 10, gifts: 30, closing: 55 });
    expect((await out(worker, "broken", 5, 4, { reason: " " })).body.field).toBe("reason");
    expect((await out(worker, "gift", 5, 4, { recipient: "" })).body.field).toBe("recipient");
  });
  it("values a gift at the price of that moment, for good, and shows it to nobody without money access", async () => {
    await prisma.price.create({ data: { perCrate: 420, perLooseEgg: 14, effectiveFrom: new Date(at(-60)) } });
    await collect(worker, 100, 0);
    await out(worker, "gift", 32, 1);
    await prisma.price.create({ data: { perCrate: 500, perLooseEgg: 20, effectiveFrom: new Date(at(2)) } });
    expect((await theDay(manager)).entries[0].gift.value).toBe(420 + 2 * 14);
    const seen = [await theDay(worker), (await worker.send("GET", E)).body];
    expect(JSON.stringify(seen)).not.toMatch(/value|448|perCrate/);
  });
  it("lets a worker's gift wait for approval, once; the eggs are gone whatever the answer", async () => {
    await collect(worker, 100, 0);
    const { body: gift } = await out(worker, "gift", 30, 1);
    expect((await worker.send("GET", E)).body.giftsWaiting).toEqual([]);
    expect((await manager.send("GET", E)).body.giftsWaiting).toHaveLength(1);
    const answer = (who: Staff, body: Entry) => who.send("POST", `${E}/${gift.id}/approval`, body);
    expect((await answer(worker, { approved: true })).status).toBe(403);
    expect((await answer(manager, { approved: false })).body.field).toBe("note");
    expect((await answer(manager, { approved: false, note: "Nobody asked me" })).status).toBe(200);
    expect((await answer(owner, { approved: true })).status).toBe(409);
    expect(await stock()).toBe(70);
    const { body: own } = await out(manager, "gift", 10, 2);
    expect((await theDay()).entries.find((e: { id: string }) => e.id === own.id).gift).toMatchObject({ approval: "approved", approvedBy: "Test manager" });
  });
});

describe("stock can't go below zero", () => {
  it("refuses, and two phones can't both take the last tray", async () => {
    await collect(worker, 30, 0);
    const both = await Promise.all([out(worker, "home_use", 30, 1), out(manager, "gift", 30, 1)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stock()).toBe(0);
  });
  it("also refuses a late entry that would empty the store in the past", async () => {
    await collect(worker, 60, 0);
    await out(worker, "home_use", 50, 10);
    await collect(worker, 500, 0, { happenedAt: at(0, addDays(DAY, 1)) });
    const late = await out(worker, "broken", 20, 5);
    expect(late.status).toBe(409);
    expect(late.body.message).toContain("only 10 eggs");
    expect((await out(worker, "broken", 10, 5)).status).toBe(201);
  });
  it("lets only the owner go below zero, with a reason that is kept", async () => {
    await collect(worker, 10, 0);
    expect((await out(manager, "home_use", 40, 1, { override: "Trust me" })).status).toBe(403);
    expect((await out(owner, "home_use", 40, 1)).body.field).toBe("override");
    expect((await out(owner, "home_use", 40, 1, { override: "Morning eggs not entered yet" })).status).toBe(201);
    expect(await stock()).toBe(-30);
    expect((await theDay()).entries[0].overrideReason).toBe("Morning eggs not entered yet");
    // Bringing eggs in is always fine; taking more out needs a reason again.
    expect((await collect(worker, 20, 0, { happenedAt: at(0, addDays(DAY, 1)) })).status).toBe(201);
    expect((await out(owner, "broken", 1, 3)).status).toBe(409);
  });
});

describe("counting the store", () => {
  it("starts the record with the first count, without calling it a mistake", async () => {
    expect((await countStore(owner, 1200, 0)).status).toBe(201);
    expect(await theDay()).toMatchObject({ openingStock: 1200, difference: 0, closing: 1200 });
  });
  it("needs an explanation when the count differs", async () => {
    await countStore(owner, 100, 0);
    const refused = await countStore(manager, 88, 10);
    expect([refused.status, refused.body.field]).toEqual([422, "note"]);
    expect(refused.body.message).toContain("12 eggs fewer");
    expect((await countStore(manager, 100, 5)).status).toBe(201);
    expect((await countStore(manager, 88, 10, { note: "Probably broken" })).status).toBe(201);
    expect(await theDay()).toMatchObject({ difference: -12, closing: 88 });
    expect((await countStore(worker, 88, 11)).status).toBe(403);
  });
  it("lets a late entry explain the difference instead of counting it twice", async () => {
    await countStore(owner, 100, 0);
    await countStore(manager, 70, 60, { note: "A tray is missing" });
    await out(manager, "gift", 30, 30);
    expect(await stock()).toBe(70);
    expect(await theDay()).toMatchObject({ gifts: 30, difference: 0, closing: 70 });
  });
});

describe("cancelling", () => {
  const cancel = (who: Staff, id: string, more: Entry = {}) => who.send("POST", `${E}/${id}/void`, { reason: "Typed twice", ...more });
  it("gives the eggs back and keeps the entry in sight", async () => {
    await collect(worker, 100, 0);
    const { body } = await out(worker, "broken", 40, 1);
    expect((await cancel(worker, body.id)).status).toBe(403);
    expect((await cancel(manager, body.id)).status).toBe(200);
    expect((await cancel(manager, body.id)).status).toBe(409);
    expect(await stock()).toBe(100);
    const day = await theDay();
    expect(day.broken).toBe(0);
    expect(day.entries[0].voided).toMatchObject({ by: "Test manager", reason: "Typed twice" });
  });
  it("won't cancel a collection whose eggs have already left, unless the owner says why", async () => {
    const { body } = await collect(worker, 100, 0);
    await out(worker, "home_use", 90, 1);
    expect((await cancel(manager, body.id)).status).toBe(409);
    expect((await cancel(owner, body.id, { override: "Counting again tonight" })).status).toBe(200);
    expect(await stock()).toBe(-90);
  });
});

describe("the day's record", () => {
  it("adds up every day, and each day opens where the last one closed", async () => {
    const before = addDays(DAY, -1);
    await countStore(owner, 500, 0, { happenedAt: at(-1, before) });
    await collect(worker, 1500, 0, { happenedAt: at(0, before), broken: 4 });
    await out(worker, "broken", 11, 0, { happenedAt: at(5, before) });
    await collect(worker, 1600, 0);
    await out(manager, "gift", 60, 1);
    await countStore(manager, 3500, 2, { note: "Miscounted" });
    await out(worker, "home_use", 7, 3);
    const days = [await theDay(manager, before), await theDay(manager, DAY), await theDay(manager, addDays(DAY, 1))];
    for (const d of days) expect(d.opening + d.collected + d.openingStock + d.difference - d.broken - d.gifts - d.homeUse).toBe(d.closing);
    expect(days[1].opening).toBe(days[0].closing);
    expect(days[2]).toMatchObject({ opening: 3493, closing: 3493, entries: [] });
    expect(await stock()).toBe(3493);
    expect((await theDay(manager, "2026-13-45")).field).toBe("day");
  });
  it("writes down who did what", async () => {
    await collect(worker, 1574, 0);
    const [entry] = (await owner.send("GET", "/api/farm/settings/activity")).body.events;
    expect(entry).toMatchObject({ who: "Test worker", action: "Recorded a collection", description: "52 trays + 14 eggs" });
  });
});

describe("the egg table", () => {
  const table = async (from: string, to: string) => (await worker.send("GET", `${E}/table?from=${from}&to=${to}`)).body;
  it("has a row for every day, and each one adds up", async () => {
    await collect(worker, 900, 0, { broken: 4 });
    await out(worker, "broken", 10, 70);
    await out(worker, "home_use", 5, 80);
    await countStore(manager, 880, 90, { note: "Five missing" });
    const next = addDays(DAY, 1);
    await worker.send("POST", `${E}/collections`, { id: uuid(), good: 100, broken: 0, happenedAt: at(0, next) });
    const { days } = await table(addDays(DAY, -1), next);
    expect(days).toEqual([
      { day: addDays(DAY, -1), opening: 0, collected: 0, held: 0, broken: 0, sold: 0, given: 0, corrections: 0, closing: 0 },
      { day: DAY, opening: 0, collected: 900, held: 0, broken: 14, sold: 0, given: 5, corrections: -5, closing: 880 },
      { day: next, opening: 880, collected: 100, held: 0, broken: 0, sold: 0, given: 0, corrections: 0, closing: 980 },
    ]);
    expect((await table(DAY, DAY)).days[0].closing).toBe((await theDay()).closing);
  });
  it("leaves out cancelled entries and refuses days that make no sense", async () => {
    const { body } = await collect(worker, 600, 0);
    await manager.send("POST", `${E}/${body.id}/void`, { reason: "Twice" });
    expect((await table(DAY, DAY)).days[0]).toMatchObject({ collected: 0, closing: 0 });
    expect((await worker.send("GET", `${E}/table?from=${DAY}&to=${addDays(DAY, -3)}`)).status).toBe(422);
  });
});
