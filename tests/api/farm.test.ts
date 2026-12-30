import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { farmDay } from "@shared/time";
import { priceAt } from "@server/modules/settings/prices";
import { loadDemo, wipeDemo } from "@server/modules/demo/demo";
import { emptyDatabase, makeApp, prisma, staffClient, uuid } from "./helpers";

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(emptyDatabase);
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
type Staff = Awaited<ReturnType<typeof staffClient>>;

async function groupWithCages(manager: Staff) {
  const { body: group } = await manager.send("POST", "/api/farm/flock/groups", { name: "Group C" });
  const { body } = await manager.send("POST", "/api/farm/flock/places", { kind: "cage_row", house: "C cages", sides: "one", rows: 2 });
  const [top, second] = body.places.map((p: { id: string }) => p.id);
  const record = (who: Staff, e: Record<string, unknown>) => who.send("POST", "/api/farm/flock/events", { id: uuid(), groupId: group.id, placeId: top, happenedAt: ago(1), ...e });
  const see = async () => (await manager.send("GET", "/api/farm/flock")).body.groups[0];
  return { group, top, second, record, see };
}

describe("flock", () => {
  it("names rows on both sides, top first", async () => {
    const m = await staffClient(app, "manager");
    const { body } = await m.send("POST", "/api/farm/flock/places", { kind: "cage_row", house: "A cages", sides: "both", rows: 4 });
    expect(body.places).toHaveLength(8);
    expect(body.places[0].name).toBe("A cages: Left side, row 1 (top)");
    expect((await m.send("POST", "/api/farm/flock/places", { kind: "floor_pen", house: "a CAGES" })).status).toBe(409);
  });
  it("keeps laying status per row, so a group can be partly laying", async () => {
    const m = await staffClient(app, "manager");
    const { record, see, second } = await groupWithCages(m);
    await record(m, { type: "count", birds: 500, provisional: true });
    await record(m, { type: "count", birds: 500, placeId: second });
    await record(m, { type: "status", laying: "laying" });
    expect(await see()).toMatchObject({ birds: 1000, laying: 500, provisional: true });
  });
  it("saves an entry once when a phone sends it twice, even at the same moment", async () => {
    const m = await staffClient(app, "manager");
    const w = await staffClient(app, "worker");
    const { record, see } = await groupWithCages(m);
    await record(m, { type: "count", birds: 100, happenedAt: ago(5) });
    const id = uuid();
    const happened = ago(1);
    const sent = await Promise.all([1, 2, 3].map(() => record(w, { id, type: "death", birds: 2, happenedAt: happened })));
    expect(sent.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect((await see()).birds).toBe(98);
    // Same entry, edited after the first try got through: say so instead of quietly keeping the old number.
    expect((await record(w, { id, type: "death", birds: 3, happenedAt: happened })).status).toBe(409);
  });
  it("doesn't let two phones move the same last birds", async () => {
    const m = await staffClient(app, "manager");
    const { record, see, second } = await groupWithCages(m);
    await record(m, { type: "count", birds: 10, happenedAt: ago(5) });
    const moves = await Promise.all([1, 2].map(() => record(m, { type: "move", birds: 10, toPlaceId: second })));
    expect(moves.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await see()).birds).toBe(10);
  });
  it("lets workers record deaths only", async () => {
    const m = await staffClient(app, "manager");
    const w = await staffClient(app, "worker");
    const { record } = await groupWithCages(m);
    await record(m, { type: "count", birds: 10, happenedAt: ago(5) });
    expect((await record(w, { type: "death", birds: 1 })).status).toBe(201);
    for (const e of [{ type: "count", birds: 5 }, { type: "cull", birds: 1 }, { type: "arrival", birds: 1 }, { type: "status", laying: "laying" }]) {
      expect((await record(w, e)).status, e.type).toBe(403);
    }
  });
  it("refuses more deaths than birds, decimals and future entries", async () => {
    const m = await staffClient(app, "manager");
    const { record } = await groupWithCages(m);
    await record(m, { type: "count", birds: 10, happenedAt: ago(5) });
    expect((await record(m, { type: "death", birds: 11 })).status).toBe(409);
    expect((await record(m, { type: "death", birds: 1.5 })).status).toBe(422);
    expect((await record(m, { type: "death", birds: 1, happenedAt: ago(-2) })).status).toBe(422);
    expect(await prisma.flockEvent.count()).toBe(1);
  });
  it("cancels a mistake with a reason and keeps it in the history", async () => {
    const m = await staffClient(app, "manager");
    const { record, see, group } = await groupWithCages(m);
    await record(m, { type: "count", birds: 100, happenedAt: ago(5) });
    const { body } = await record(m, { type: "death", birds: 20 });
    expect((await m.send("POST", `/api/farm/flock/events/${body.id}/void`, { reason: "" })).status).toBe(422);
    expect((await m.send("POST", `/api/farm/flock/events/${body.id}/void`, { reason: "Meant 2" })).status).toBe(200);
    expect((await m.send("POST", `/api/farm/flock/events/${body.id}/void`, { reason: "again" })).status).toBe(409);
    expect((await see()).birds).toBe(100);
    const { body: history } = await m.send("GET", `/api/farm/flock/groups/${group.id}/history`);
    expect(history.events[0].voided).toMatchObject({ by: "Test manager", reason: "Meant 2" });
  });
  it("won't cancel a count that later entries depend on, or hide a place with birds", async () => {
    const m = await staffClient(app, "manager");
    const { record, top } = await groupWithCages(m);
    const { body } = await record(m, { type: "count", birds: 100, happenedAt: ago(5) });
    await record(m, { type: "death", birds: 1 });
    expect((await m.send("POST", `/api/farm/flock/events/${body.id}/void`, { reason: "x" })).status).toBe(409);
    expect((await m.send("PUT", `/api/farm/flock/places/${top}`, { active: false })).status).toBe(409);
  });
  it("records when it happened, when it was entered, and who did it", async () => {
    const m = await staffClient(app, "manager");
    const { record } = await groupWithCages(m);
    const happened = ago(72);
    const { body } = await record(m, { type: "count", birds: 100, happenedAt: happened });
    const saved = await prisma.flockEvent.findUniqueOrThrow({ where: { id: body.id } });
    expect(saved.happenedAt.toISOString()).toBe(happened);
    expect(Date.now() - saved.enteredAt.getTime()).toBeLessThan(60_000);
    expect(await prisma.auditEvent.findFirst({ where: { entityId: body.id } })).toMatchObject({ staffId: m.staff.id, action: "Recorded a head count" });
  });
});

describe("price", () => {
  it("keeps every price and the time it started", async () => {
    const o = await staffClient(app, "owner");
    const before = new Date();
    await o.send("POST", "/api/farm/settings/price", { perCrate: 420, perLooseEgg: 14 });
    const between = new Date();
    await new Promise((r) => setTimeout(r, 20));
    await o.send("POST", "/api/farm/settings/price", { perCrate: 450, perLooseEgg: 15 });
    expect((await priceAt(new Date(before.getTime() - 1000)))).toBeNull();
    expect((await priceAt(between))?.perCrate).toBe(420);
    expect((await priceAt())?.perCrate).toBe(450);
    expect((await o.send("GET", "/api/shop/offer")).body.pricePerCrate).toBe(450);
  });
  it("can start later but never in the past", async () => {
    const o = await staffClient(app, "owner");
    await o.send("POST", "/api/farm/settings/price", { perCrate: 420, perLooseEgg: 14 });
    expect((await o.send("POST", "/api/farm/settings/price", { perCrate: 450, perLooseEgg: 15, effectiveFrom: ago(-24) })).status).toBe(201);
    expect((await o.send("POST", "/api/farm/settings/price", { perCrate: 400, perLooseEgg: 13, effectiveFrom: ago(24) })).status).toBe(422);
    expect((await o.send("GET", "/api/farm/settings/price")).body.current.perCrate).toBe(420);
  });
});

describe("settings", () => {
  it("changes how eggs are counted from a day on, never backwards", async () => {
    const o = await staffClient(app, "owner");
    const tomorrow = farmDay(new Date(Date.now() + 86_400_000));
    expect((await o.send("POST", "/api/farm/settings/counting", { mode: "per_group", fromDate: "2026-01-01" })).status).toBe(422);
    expect((await o.send("POST", "/api/farm/settings/counting", { mode: "per_group", fromDate: tomorrow })).status).toBe(201);
    expect((await o.send("GET", "/api/farm/settings/counting")).body).toMatchObject({ current: "whole_farm", changes: [{ mode: "per_group", fromDate: tomorrow }] });
  });
  it("saves business details and logs the old ones", async () => {
    const o = await staffClient(app, "owner");
    expect((await o.send("PUT", "/api/farm/settings/business", { name: "Netnat & Kal Limited", phone: "0712 345 678", location: "Chematich", kraPin: "" })).body.phone).toBe("0712345678");
    const log = await prisma.auditEvent.findFirstOrThrow({ where: { action: "Changed business details" } });
    expect(log.details).toMatchObject({ before: { phone: null }, after: { phone: "0712345678" } });
  });
});

describe("demo data", () => {
  it("matches the farm as described, all provisional, and loads only once", async () => {
    const o = await staffClient(app, "owner");
    await loadDemo();
    await loadDemo();
    const { groups } = (await o.send("GET", "/api/farm/flock")).body;
    expect(groups.map((g: { name: string; birds: number; laying: number; places: unknown[]; provisional: boolean }) => [g.name, g.birds, g.laying, g.places.length, g.provisional])).toEqual([
      ["Group A", 1000, 1000, 8, true], ["Group B", 1000, 1000, 8, true], ["Group C", 2000, 500, 4, true], ["Group D", 2000, 0, 1, true],
    ]);
  });
  it("wipes completely, leaving real accounts", async () => {
    const o = await staffClient(app, "owner");
    await loadDemo();
    // The demo price doesn't count as the owner having set one.
    expect((await o.send("GET", "/api/farm/settings/checklist")).body).toMatchObject({ price: false, demoData: true });
    expect((await wipeDemo()).keptGroups).toEqual([]);
    expect(await Promise.all([prisma.flockGroup.count(), prisma.place.count(), prisma.flockEvent.count(), prisma.customer.count(), prisma.price.count(), prisma.eggMovement.count(), prisma.staff.count()])).toEqual([0, 0, 0, 0, 0, 0, 1]);
  });
  it("keeps a demo group once real entries were added to it", async () => {
    const o = await staffClient(app, "owner");
    await loadDemo();
    const { groups } = (await o.send("GET", "/api/farm/flock")).body;
    await o.send("POST", "/api/farm/flock/events", { id: uuid(), type: "count", birds: 124, groupId: groups[0].id, placeId: groups[0].places[0].id, happenedAt: new Date().toISOString() });
    expect((await wipeDemo()).keptGroups).toEqual(["Group A"]);
    expect((await o.send("GET", "/api/farm/flock")).body.groups).toMatchObject([{ name: "Group A", birds: 999, demo: false }]);
  });
});
