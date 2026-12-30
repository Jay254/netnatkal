import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, dayStart, farmDay } from "@shared/time";
import { emptyDatabase, makeApp, prisma, staffClient, uuid } from "./helpers";

/* Names, doses and days here are made up for the tests. None of them is advice. */
type Staff = Awaited<ReturnType<typeof staffClient>>;
type Entry = Record<string, unknown>;
let app: FastifyInstance;
let owner: Staff, manager: Staff, worker: Staff;
let groupId: string, batchId: string, photoId: string;
const TODAY = farmDay();
const H = "/api/farm/health";
const E = "/api/farm/eggs";
/** Noon some days ago. */
const at = (daysAgo: number, minutes = 0) => new Date(+dayStart(addDays(TODAY, -daysAgo)) + 12 * 3_600_000 + minutes * 60_000).toISOString();

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const sendPhoto = (who: Staff, payload: Buffer, type = "image/jpeg") => app.inject({ method: "POST", url: `${H}/photos`, payload, headers: { cookie: who.cookie, "content-type": type } });

async function addGroup(name: string, laying: string | null = "laying") {
  const group = await prisma.flockGroup.create({ data: { name } });
  const { body } = await manager.send("POST", "/api/farm/flock/places", { kind: "floor_pen", house: `${name} pen` });
  const place = await prisma.place.findFirstOrThrow({ where: { house: `${name} pen` } });
  expect(body).toBeTruthy();
  await prisma.flockEvent.create({ data: { id: uuid(), groupId: group.id, placeId: place.id, type: "count", birds: 500, happenedAt: new Date(at(60)) } });
  if (laying) await prisma.flockEvent.create({ data: { id: uuid(), groupId: group.id, placeId: place.id, type: "status", laying: laying as "laying", happenedAt: new Date(at(59)) } });
  return group.id;
}
const addBatch = async (more: Entry = {}) => (await manager.send("POST", `${H}/batches`, { groupId, name: `Batch ${uuid()}`, hatchedOn: addDays(TODAY, -100), ...more })).body.id as string;

beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => {
  await emptyDatabase();
  [owner, manager, worker] = await Promise.all([staffClient(app, "owner"), staffClient(app, "manager"), staffClient(app, "worker")]);
  groupId = await addGroup("Group A");
  batchId = await addBatch({ name: "Batch 1" });
  photoId = (await sendPhoto(manager, JPEG)).json().id;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const full = (more: Entry = {}) => ({ name: "Test product", kind: "medicine", protects: "a made-up illness", method: "drinking_water", dose: "made up for a test", withdrawalDays: 0, source: "This test", photoId, rules: [], ...more });
const VET = { vetName: "Test Vet", vetDate: TODAY };
async function addProduct(more: Entry = {}, approve = true) {
  const { status, body } = await manager.send("POST", `${H}/products`, full(more));
  expect(status, JSON.stringify(body)).toBe(201);
  if (approve) expect((await owner.send("POST", `${H}/products/${body.id}/approve`, VET)).status).toBe(200);
  return body.id as string;
}
const give = (who: Staff, productId: string, more: Entry = {}) =>
  who.send("POST", `${H}/treatments`, { id: uuid(), productId, batchId, birds: 500, expiresOn: addDays(TODAY, 200), checked: true, happenedAt: at(2), ...more });
const collect = (daysAgo: number, good: number, more: Entry = {}) => worker.send("POST", `${E}/collections`, { id: uuid(), good, broken: 0, happenedAt: at(daysAgo, 60), ...more });
const now = async (who = manager) => (await who.send("GET", H)).body;
const eggs = async () => { const { stock, held } = (await worker.send("GET", E)).body; return { stock, held }; };

describe("photos", () => {
  it("keeps a JPEG and gives it only to staff", async () => {
    const got = await app.inject({ method: "GET", url: `${H}/photos/${photoId}`, headers: { cookie: worker.cookie } });
    expect(got.rawPayload.equals(JPEG)).toBe(true);
    expect(got.headers).toMatchObject({ "content-type": "image/jpeg", "x-content-type-options": "nosniff" });
    expect((await app.inject({ method: "GET", url: `${H}/photos/${photoId}` })).statusCode).toBe(401);
  });
  it("refuses anything else, and very large ones", async () => {
    expect((await sendPhoto(worker, Buffer.from("<script>alert(1)</script>".repeat(20)))).statusCode).toBe(422);
    expect((await sendPhoto(worker, JPEG, "image/svg+xml")).statusCode).toBeGreaterThanOrEqual(400);
    expect((await sendPhoto(worker, Buffer.concat([JPEG, Buffer.alloc(900_000)]))).statusCode).toBe(413);
    expect(await prisma.photo.count()).toBe(1);
  });
});

describe("the library", () => {
  it("starts empty: nothing is made up for the farm", async () => {
    expect((await now()).products).toEqual([]);
  });
  it("approves only a complete entry, and only for the owner", async () => {
    const id = await addProduct({ dose: "", withdrawalDays: null, photoId: null }, false);
    expect((await now()).products[0]).toMatchObject({ approved: null, missing: ["a photo of the packaging", "the dose", "the egg withdrawal days"] });
    expect((await owner.send("POST", `${H}/products/${id}/approve`, VET)).status).toBe(409);
    await manager.send("PUT", `${H}/products/${id}`, full());
    expect((await manager.send("POST", `${H}/products/${id}/approve`, VET)).status).toBe(403);
    expect((await owner.send("POST", `${H}/products/${id}/approve`, { ...VET, vetName: "" })).status).toBe(422);
    expect((await owner.send("POST", `${H}/products/${id}/approve`, { ...VET, vetDate: addDays(TODAY, 1) })).status).toBe(422);
    expect((await owner.send("POST", `${H}/products/${id}/approve`, VET)).status).toBe(200);
    expect((await now()).products[0].approved).toMatchObject(VET);
  });
  it("makes an entry a draft again after any change", async () => {
    const id = await addProduct({ rules: [{ ageDays: 100 }] });
    await owner.send("PUT", `${H}/batches/${batchId}/reminders`, { from: addDays(TODAY, -10) });
    expect((await now()).due).toHaveLength(1);
    const [rule] = (await now()).products[0].rules;
    await owner.send("PUT", `${H}/products/${id}`, full({ rules: [{ ...rule, ageDays: 101 }] }));
    const after = await now();
    expect(after.products[0].approved).toBeNull();
    expect(after.products[0].rules).toEqual([{ ...rule, ageDays: 101 }]);
    expect(after.due).toEqual([]);
  });
  it("doesn't take two entries with one name, or a time without days", async () => {
    await addProduct();
    expect((await manager.send("POST", `${H}/products`, full())).body.field).toBe("name");
    expect((await manager.send("POST", `${H}/products`, full({ name: "Other", rules: [{ note: "sometime" }] }))).status).toBe(422);
  });
});

describe("reminders", () => {
  it("need an approved entry and the owner's yes", async () => {
    await addProduct({ rules: [{ ageDays: 98 }] });
    expect((await now(worker)).due[0]).toMatchObject({ state: "off" });
    expect((await manager.send("PUT", `${H}/batches/${batchId}/reminders`, { from: TODAY })).status).toBe(403);
    await owner.send("PUT", `${H}/batches/${batchId}/reminders`, { from: addDays(TODAY, -5) });
    expect((await now(worker)).due[0]).toMatchObject({ state: "overdue", day: addDays(TODAY, -2) });
  });
  it("stop when the dose is recorded and come back when it is cancelled", async () => {
    const id = await addProduct({ rules: [{ ageDays: 98 }] });
    await owner.send("PUT", `${H}/batches/${batchId}/reminders`, { from: addDays(TODAY, -5) });
    const { ruleId } = (await now()).due[0];
    const { status, body } = await give(worker, id, { ruleId });
    expect(status, JSON.stringify(body)).toBe(201);
    expect((await now()).due[0].state).toBe("done");
    expect((await now()).treatments[0]).toMatchObject({ ruleId, birds: 500, dose: "made up for a test", givenBy: worker.staff.name });
    expect((await manager.send("POST", `${H}/treatments/${body.id}/void`, { reason: "Wrong birds" })).status).toBe(200);
    expect((await now()).due[0].state).toBe("overdue");
  });
  it("match the dose to the schedule when nobody says which one it is", async () => {
    const id = await addProduct({ rules: [{ ageDays: 98 }, { ageDays: 300 }] });
    await give(worker, id);
    const { products, treatments } = await now();
    expect(treatments[0].ruleId).toBe(products[0].rules[0].id);
  });
});

describe("giving something", () => {
  it("needs the checks, and saves an entry once however often it is sent", async () => {
    const id = await addProduct();
    expect((await give(worker, id, { checked: false })).status).toBe(422);
    const entry = { id: uuid() };
    const sent = await Promise.all([1, 2, 3].map(() => give(worker, id, entry)));
    expect(sent.map((s) => s.status).sort()).toEqual([200, 200, 201]);
    expect(await prisma.treatment.count()).toBe(1);
    expect((await give(worker, id, { ...entry, birds: 3 })).status).toBe(409);
  });
  it("stops a worker on a warning; a manager needs a reason, and it is kept", async () => {
    const id = await addProduct();
    const old = { expiresOn: addDays(TODAY, -30) };
    const refused = await give(worker, id, { ...old, override: "It looks fine" });
    expect(refused).toMatchObject({ status: 409, body: { field: "override" } });
    expect(refused.body.message).toMatch(/expired.*ask the owner or manager/i);
    expect((await give(manager, id, old)).status).toBe(409);
    expect((await give(manager, id, { ...old, override: "The vet agreed by phone" })).status).toBe(201);
    expect((await now()).treatments[0].overrideReason).toBe("The vet agreed by phone");
  });
  it("warns about drafts, about the wrong time, and about the same day twice", async () => {
    const draft = await addProduct({ name: "Draft" }, false);
    expect((await give(worker, draft)).body.message).toMatch(/draft/);
    const early = await addProduct({ name: "Early", rules: [{ ageDays: 200 }] });
    expect((await give(worker, early)).body.message).toMatch(/Too early/);
    const twice = await addProduct({ name: "Twice" });
    expect((await give(worker, twice)).status).toBe(201);
    expect((await give(worker, twice)).body.message).toMatch(/already got it/);
  });
  it("refuses a product that isn't the one that was due", async () => {
    await addProduct({ name: "Right", rules: [{ ageDays: 98 }] });
    const wrong = await addProduct({ name: "Wrong" });
    const { ruleId } = (await now()).due[0];
    expect(await give(owner, wrong, { ruleId, override: "Never mind" })).toMatchObject({ status: 409, body: { field: "productId" } });
  });
});

describe("egg withdrawal", () => {
  it("keeps every collection out of the store until the days are over", async () => {
    const id = await addProduct({ withdrawalDays: 2 });
    await give(worker, id, { happenedAt: at(4) }); // the day itself and 2 more are held; yesterday is free again
    for (const day of [4, 3, 2]) expect((await collect(day, 100)).body.held, `${day} days ago`).toBe(true);
    expect((await collect(1, 100)).body.held).toBe(false);
    expect(await eggs()).toEqual({ stock: 100, held: 300 });
    const day = (await manager.send("GET", `${E}/days/${addDays(TODAY, -3)}`)).body;
    expect(day).toMatchObject({ collected: 0, collectedHeld: 100, closing: 0 });
    expect((await manager.send("GET", "/api/farm/sales/counter")).body).toMatchObject({ free: 100, held: 300 });
  });
  it("holds nothing before it was given, without withdrawal days, or for birds that don't lay", async () => {
    const none = await addProduct({ name: "None", withdrawalDays: 0 });
    await give(worker, none, { happenedAt: at(3) });
    const some = await addProduct({ name: "Some", withdrawalDays: 5 });
    await give(worker, some, { happenedAt: at(2) });
    expect((await collect(3, 50)).body.held).toBe(false);
    expect((await collect(1, 50)).body.held).toBe(true);
  });
  it("only looks at groups that can lay, and plays safe when nobody wrote it down", async () => {
    const id = await addProduct({ withdrawalDays: 5 });
    groupId = await addGroup("Young", "not_laying");
    const young = await addBatch();
    await give(worker, id, { batchId: young });
    const safe = await collect(1, 50);
    expect(safe.body.held).toBe(false);
    await owner.send("POST", `${E}/${safe.body.id}/void`, { reason: "To record it again" });
    groupId = await addGroup("Unknown", null);
    await give(worker, id, { batchId: await addBatch() });
    expect((await collect(1, 50)).body.held).toBe(true);
  });
  it("holds everything while the days aren't known, until the owner fills them in", async () => {
    const id = await addProduct({ withdrawalDays: null }, false);
    const { body } = await give(manager, id, { happenedAt: at(5), override: "The vet is on the way" });
    expect((await collect(2, 50)).body.held).toBe(true);
    const fill = (who: Staff) => who.send("POST", `${H}/treatments/${body.id}/withdrawal`, { days: 3, source: "Label" });
    expect((await fill(manager)).status).toBe(403);
    expect((await fill(owner)).status).toBe(200);
    expect((await fill(owner)).status).toBe(409);
    expect((await collect(1, 50)).body.held).toBe(false);
    expect(await eggs()).toEqual({ stock: 50, held: 50 });
  });
  it("holds only the treated group's eggs when they are kept apart", async () => {
    const id = await addProduct({ withdrawalDays: 5 });
    expect((await collect(1, 50, { apart: true })).body.field).toBe("apart");
    await give(worker, id, { eggsApart: true });
    expect((await collect(1, 50)).body.held).toBe(false);
    expect((await collect(1, 20, { apart: true })).body.held).toBe(true);
    expect(await eggs()).toEqual({ stock: 50, held: 20 });
  });
  it("holds by group when each group is counted separately", async () => {
    await prisma.countingMode.create({ data: { mode: "per_group", fromDate: new Date(`${addDays(TODAY, -10)}T00:00:00Z`), setById: owner.staff.id } });
    const other = await addGroup("Group B");
    await give(worker, await addProduct({ withdrawalDays: 5 }));
    expect((await collect(1, 50, { groupId })).body.held).toBe(true);
    expect((await collect(1, 50, { groupId: other })).body.held).toBe(false);
  });
  it("pulls eggs back out of the store when the medicine is entered late, and says how many are gone", async () => {
    const id = await addProduct({ withdrawalDays: 10 });
    await collect(3, 40); // before it was given: safe
    await collect(2, 100);
    await collect(1, 100);
    await manager.send("POST", `${E}/out`, { id: uuid(), type: "home_use", eggs: 90, reason: "Kitchen", happenedAt: at(1, 90) });
    expect((await give(worker, id)).body).toMatchObject({ held: 150, gone: 50 });
    expect(await eggs()).toEqual({ stock: 0, held: 150 });
    // A second medicine over the same days doesn't hold the same eggs twice.
    expect((await give(worker, await addProduct({ name: "Second", withdrawalDays: 10 }))).body.held).toBe(0);
    expect(await eggs()).toEqual({ stock: 0, held: 150 });
  });
});

describe("the held eggs", () => {
  const change = (who: Staff, action: string, n: number, more: Entry = {}) => who.send("POST", `${E}/held`, { id: uuid(), action, eggs: n, reason: "Buried", happenedAt: at(0, -700), ...more });
  beforeEach(async () => {
    await give(worker, await addProduct({ withdrawalDays: 5 }));
    await collect(1, 100);
  });
  it("can be thrown away by a manager, and put back only by the owner with a reason", async () => {
    expect((await change(worker, "thrown_away", 10)).status).toBe(403);
    expect((await change(manager, "thrown_away", 101)).status).toBe(409);
    expect((await change(manager, "thrown_away", 60)).status).toBe(201);
    expect(await eggs()).toEqual({ stock: 0, held: 40 });
    expect((await change(manager, "released", 40)).status).toBe(403);
    expect((await change(owner, "released", 40, { reason: "" })).status).toBe(422);
    expect((await change(owner, "released", 40)).status).toBe(201);
    expect(await eggs()).toEqual({ stock: 40, held: 0 });
  });
  it("are saved once, and can't be cancelled below zero", async () => {
    const entry = { id: uuid() };
    expect((await change(manager, "thrown_away", 80, entry)).status).toBe(201);
    expect((await change(manager, "thrown_away", 80, entry)).status).toBe(200);
    const collection = await prisma.eggMovement.findFirstOrThrow({ where: { type: "collected" } });
    expect((await manager.send("POST", `${E}/${collection.id}/void`, { reason: "Twice" })).status).toBe(409);
    expect((await manager.send("POST", `${E}/${entry.id}/void`, { reason: "Not thrown away" })).status).toBe(200);
    expect((await manager.send("POST", `${E}/${collection.id}/void`, { reason: "Twice" })).status).toBe(200);
    expect(await eggs()).toEqual({ stock: 0, held: 0 });
  });
  it("show in the report without being counted as stock", async () => {
    await change(manager, "thrown_away", 30);
    const { eggs: sum } = (await owner.send("GET", `/api/farm/reports?from=${addDays(TODAY, -5)}&to=${TODAY}`)).body;
    expect(sum).toMatchObject({ collected: 0, collectedHeld: 100, thrownAway: 30, closing: 0, difference: 0 });
  });
});

describe("batches", () => {
  it("can't hatch tomorrow or arrive before they hatch, and stay in their group once treated", async () => {
    const add = (more: Entry) => manager.send("POST", `${H}/batches`, { groupId, name: "New", ...more });
    expect((await add({ hatchedOn: addDays(TODAY, 1) })).body.field).toBe("hatchedOn");
    expect((await add({ hatchedOn: TODAY, arrivedOn: addDays(TODAY, -1) })).body.field).toBe("arrivedOn");
    await give(worker, await addProduct());
    const other = await addGroup("Group B");
    expect((await manager.send("PUT", `${H}/batches/${batchId}`, { groupId: other, name: "Batch 1" })).status).toBe(409);
  });
});
