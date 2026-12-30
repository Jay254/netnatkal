import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, farmDay } from "@shared/time";
import { emptyDatabase, makeApp, prisma, staffClient, uuid } from "./helpers";

type Staff = Awaited<ReturnType<typeof staffClient>>;
type Entry = Record<string, unknown>;
let app: FastifyInstance;
let owner: Staff, manager: Staff, worker: Staff;
let mash: string;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => {
  await emptyDatabase();
  [owner, manager, worker] = await Promise.all([staffClient(app, "owner"), staffClient(app, "manager"), staffClient(app, "worker")]);
  mash = (await manager.send("POST", "/api/farm/stores/items", { name: "Layers mash", kind: "feed", unit: "kg", lowAt: 100 })).body.id;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const move = (who: Staff, type: string, n: number, minutes = 1, more: Entry = {}) =>
  who.send("POST", "/api/farm/stores/movements", { id: uuid(), itemId: mash, type, happenedAt: ago(minutes), ...(type === "count" ? { counted: n } : { quantity: n }), ...more });
const stores = async () => (await worker.send("GET", "/api/farm/stores")).body;

describe("stores", () => {
  it("adds up what came, was used and was counted, and warns when it is low", async () => {
    await move(manager, "received", 500, 30);
    expect((await move(worker, "used", 380, 20)).status).toBe(201);
    expect((await stores()).items[0]).toMatchObject({ stock: 120, low: false, daysLeft: null });
    await move(manager, "count", 90, 10);
    expect((await stores()).items[0]).toMatchObject({ stock: 90, low: true });
    expect((await owner.send("GET", "/api/farm/reports/waiting")).body.low).toEqual(["Layers mash"]);
  });
  it("can't use more than there is, or take back what was already used", async () => {
    const { body } = await move(manager, "received", 100, 30);
    expect((await move(worker, "used", 101)).status).toBe(409);
    await move(worker, "used", 60, 5);
    expect((await manager.send("POST", `/api/farm/stores/movements/${body.id}/void`, { reason: "Wrong" })).status).toBe(409);
    expect((await stores()).items[0].stock).toBe(40);
  });
  it("lets workers record what was used, not what came in or a count", async () => {
    expect((await move(worker, "received", 10)).status).toBe(403);
    expect((await move(worker, "count", 10)).status).toBe(403);
  });
  it("saves an entry once", async () => {
    const id = uuid();
    const sent = await Promise.all([1, 2].map(() => move(manager, "received", 100, 30, { id })));
    expect(sent.map((r) => r.status).sort()).toEqual([200, 201]);
    expect((await stores()).items[0].stock).toBe(100);
  });
});

describe("buying", () => {
  it("orders, receives what really came, and pays the bill once", async () => {
    const supplier = (await manager.send("POST", "/api/farm/suppliers", { name: "Kitale Feeds", phone: "0722 000 333" })).body.id;
    const id = uuid();
    expect((await manager.send("POST", "/api/farm/purchases", { id, supplierId: supplier, lines: [{ itemId: mash, quantity: 500, cost: 24500 }] })).status).toBe(201);
    const pay = (expenseId = uuid()) => manager.send("POST", `/api/farm/purchases/${id}/pay`, { id: expenseId, happenedAt: ago(0), paidFrom: "bank" });
    expect((await pay()).status).toBe(409); // nothing came yet
    const receive = () => manager.send("POST", `/api/farm/purchases/${id}/receive`, { total: 22050, billNumber: "KF-88", lines: [{ itemId: mash, received: 450 }] });
    expect((await Promise.all([receive(), receive()])).map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await stores()).items[0].stock).toBe(450);
    expect((await manager.send("GET", "/api/farm/suppliers")).body.suppliers[0]).toMatchObject({ owed: 22050, paid: 0 });

    expect((await Promise.all([pay(), pay()])).map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await manager.send("GET", "/api/farm/suppliers")).body.suppliers[0]).toMatchObject({ owed: 0, paid: 22050 });
    // Paid by mistake: cancelling the expense opens the bill again.
    const [expense] = (await manager.send("GET", "/api/farm/expenses")).body.expenses;
    expect(expense).toMatchObject({ category: "Feed", amount: 22050 });
    await manager.send("POST", `/api/farm/expenses/${expense.id}/void`, { reason: "Wrong account" });
    expect((await pay()).status).toBe(201);
  });
  it("cancels only what hasn't come", async () => {
    const supplier = (await manager.send("POST", "/api/farm/suppliers", { name: "Kitale Feeds" })).body.id;
    const id = uuid();
    await manager.send("POST", "/api/farm/purchases", { id, supplierId: supplier, lines: [{ itemId: mash, quantity: 5, cost: 100 }] });
    expect((await manager.send("POST", `/api/farm/purchases/${id}/cancel`, { reason: "Too dear" })).status).toBe(200);
    expect((await manager.send("POST", `/api/farm/purchases/${id}/receive`, { total: 100, lines: [{ itemId: mash, received: 5 }] })).status).toBe(409);
  });
});

describe("attendance", () => {
  it("keeps the first start and end, shows workers only their own, and marks corrections", async () => {
    expect((await worker.send("POST", "/api/farm/attendance/end")).status).toBe(409);
    await worker.send("POST", "/api/farm/attendance/start");
    await manager.send("POST", "/api/farm/attendance/start");
    const first = (await worker.send("GET", "/api/farm/attendance")).body;
    await worker.send("POST", "/api/farm/attendance/start");
    const again = (await worker.send("GET", "/api/farm/attendance")).body;
    expect(again).toEqual(first);
    expect(first.rows.map((r: { name: string }) => r.name)).toEqual(["Test worker"]);
    await worker.send("POST", "/api/farm/attendance/end");
    expect((await manager.send("GET", "/api/farm/attendance")).body.rows).toHaveLength(2);

    const day = addDays(farmDay(), -1);
    const fix = (inAt: string, outAt: string | null) => manager.send("PUT", `/api/farm/attendance/${worker.staff.id}/${day}`, { inAt: `${inAt}:00+03:00`, outAt: outAt && `${outAt}:00+03:00`, reason: "Forgot to end" });
    expect((await fix(`${day}T08:00`, `${day}T07:00`)).status).toBe(422);
    expect((await fix(`${addDays(day, -1)}T08:00`, null)).status).toBe(422);
    expect((await fix(`${day}T08:00`, `${day}T17:00`)).status).toBe(200);
    expect((await manager.send("GET", "/api/farm/attendance")).body.rows[2]).toMatchObject({ day, changedBy: "Test manager", reason: "Forgot to end" });
  });
});
