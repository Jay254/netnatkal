import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cashHoldUntil } from "@shared/sales";
import { addDays, farmDay } from "@shared/time";
import { customerClient, emptyDatabase, makeApp, prisma, staffClient, uuid, type Client } from "./helpers";

type Staff = Awaited<ReturnType<typeof staffClient>>;
type Entry = Record<string, unknown>;
let app: FastifyInstance;
let owner: Staff, manager: Staff, worker: Staff;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => {
  await emptyDatabase();
  [owner, manager, worker] = await Promise.all([staffClient(app, "owner"), staffClient(app, "manager"), staffClient(app, "worker")]);
  await prisma.price.create({ data: { perCrate: 420, perLooseEgg: 14, effectiveFrom: new Date(Date.now() - 30 * 86_400_000), setById: owner.staff.id } });
  await owner.send("POST", "/api/farm/eggs/counts", { id: uuid(), counted: 300, happenedAt: ago(60) });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const cash = (amount: number) => [{ method: "cash", amount }];
const code = (n: number) => `TLT4XK81Q${n}`;
const mpesa = (amount: number, n = 1) => [{ method: "mpesa", amount, code: code(n) }];
const sell = (who: Staff, eggs: number, payments: unknown, more: Entry = {}) => who.send("POST", "/api/farm/sales", { id: uuid(), happenedAt: ago(1), eggs, payments, handOver: true, ...more });
const stock = async () => (await worker.send("GET", "/api/farm/eggs")).body.stock;
const saleOf = async (id: string) => (await owner.send("GET", `/api/farm/sales/${id}`)).body.sale;
const counter = async () => (await manager.send("GET", "/api/farm/sales/counter")).body;
const openShop = () => owner.send("PUT", "/api/farm/settings/business", { name: "Netnat & Kal Limited", till: "123456" });
const order = (c: Client, trays: number, payBy = "mpesa") => c.send("POST", "/api/shop/orders", { id: uuid(), trays, payBy });

describe("selling at the counter", () => {
  it("takes trays and loose eggs at the price of the moment, and numbers sales without gaps", async () => {
    const a = await sell(manager, 74, cash(840 + 14 * 14));
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    await prisma.price.create({ data: { perCrate: 500, perLooseEgg: 20, effectiveFrom: new Date(), setById: owner.staff.id } });
    expect((await sell(manager, 30, cash(1))).status).toBe(422);
    const b = await sell(owner, 30, cash(420));
    expect([(await saleOf(a.body.id)).number, (await saleOf(b.body.id)).number]).toEqual([1, 2]);
    expect(await saleOf(a.body.id)).toMatchObject({ total: 1036, perCrate: 420, status: "collected" });
    expect(await stock()).toBe(300 - 104);
  });
  it("never lets eggs go without the whole price", async () => {
    for (const payments of [cash(419), cash(421), [], mpesa(400)]) expect((await sell(manager, 30, payments)).status).toBe(422);
    expect((await sell(manager, 30, [...cash(200), ...mpesa(220)])).status).toBe(201);
    expect(await stock()).toBe(270);
    expect(await prisma.sale.count()).toBe(1);
  });
  it("saves a sale once however often it is sent", async () => {
    const id = uuid(), happenedAt = ago(2);
    const sent = await Promise.all([1, 2, 3].map(() => sell(manager, 30, cash(420), { id, happenedAt })));
    expect(sent.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect((await sell(manager, 60, cash(840), { id, happenedAt })).status).toBe(409);
    expect([await stock(), await prisma.payment.count()]).toEqual([270, 1]);
  });
  it("counts an M-Pesa receipt once, also when two people type it at the same moment", async () => {
    const sent = await Promise.all([sell(manager, 30, mpesa(420)), sell(owner, 30, mpesa(420))]);
    expect(sent.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stock()).toBe(270);
    expect((await sell(manager, 30, [{ method: "mpesa", amount: 420, code: "not a code" }])).status).toBe(422);
  });
  it("doesn't sell the same last tray twice", async () => {
    const sent = await Promise.all([sell(manager, 180, cash(2520)), sell(owner, 180, cash(2520))]);
    expect(sent.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stock()).toBe(120);
  });
  it("lets only the owner sell more than is free, with a reason", async () => {
    expect((await sell(manager, 330, cash(4620))).body.field).toBe("override");
    expect((await sell(manager, 330, cash(4620), { override: "Trust me" })).status).toBe(403);
    expect((await sell(owner, 330, cash(4620), { override: "One more tray behind the door" })).status).toBe(201);
    expect(await stock()).toBe(-30);
  });
  it("needs a reason for a discount, and doesn't give everything away", async () => {
    expect((await sell(manager, 30, cash(400), { discount: 20 })).body.field).toBe("discountReason");
    expect((await sell(manager, 30, cash(400), { discount: 20, discountReason: "Buys every week" })).status).toBe(201);
    expect((await sell(manager, 30, cash(1), { discount: 420, discountReason: "Friend" })).body.field).toBe("discount");
  });
  it("refuses workers", async () => {
    expect((await sell(worker, 30, cash(420))).status).toBe(403);
  });
});

describe("paid but not collected", () => {
  it("stays in the store, isn't sold again, and is handed over once by a worker who sees no money", async () => {
    const { body } = await sell(manager, 270, cash(3780), { handOver: false, customerName: "Mama Njeri" });
    expect(await stock()).toBe(300);
    expect(await counter()).toMatchObject({ stock: 300, paidWaiting: 270, free: 30 });
    expect((await sell(owner, 60, cash(840))).status).toBe(409);

    const seen = (await worker.send("GET", "/api/farm/orders")).body;
    expect(seen.orders).toHaveLength(1);
    expect(JSON.stringify(seen)).not.toMatch(/total|price|perCrate|payment|discount|claimed|3780/i);
    expect((await worker.send("POST", `/api/farm/orders/${body.id}/ready`)).status).toBe(200);
    const twice = await Promise.all([1, 2].map(() => worker.send("POST", `/api/farm/orders/${body.id}/hand-over`)));
    expect(twice.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stock()).toBe(30);
  });
});

describe("cancelling a sale", () => {
  it("gives the money back today, puts returned eggs in the store, and frees the M-Pesa code", async () => {
    const { body } = await sell(manager, 60, mpesa(840));
    expect((await manager.send("POST", `/api/farm/sales/${body.id}/void`, { reason: "Wrong buyer", eggsBack: true })).status).toBe(403);
    expect((await owner.send("POST", `/api/farm/sales/${body.id}/void`, { reason: "Wrong buyer", eggsBack: true })).status).toBe(200);
    expect((await owner.send("POST", `/api/farm/sales/${body.id}/void`, { reason: "Again", eggsBack: true })).status).toBe(409);
    expect(await stock()).toBe(300);
    expect(await saleOf(body.id)).toMatchObject({ status: "voided", number: 1, ended: { reason: "Wrong buyer" } });
    expect((await sell(manager, 60, mpesa(840))).status).toBe(201);
    const { money, eggs } = (await owner.send("GET", "/api/farm/reports")).body;
    expect(money).toMatchObject({ mpesa: 1680, refunds: 840, income: 840 });
    expect(eggs).toMatchObject({ sold: 120, returned: 60, closing: 240 });
  });
  it("leaves the stock alone when the eggs didn't come back, and the egg page can't undo a sale", async () => {
    const { body } = await sell(manager, 60, cash(840));
    expect((await owner.send("POST", `/api/farm/eggs/${body.id}/void`, { reason: "Trick" })).status).toBe(409);
    await owner.send("POST", `/api/farm/sales/${body.id}/void`, { reason: "Eggs were bad", eggsBack: false });
    expect(await stock()).toBe(240);
  });
});

describe("ordering online", () => {
  it("takes M-Pesa only with a Till, says only roughly what is there, and never lets a customer see another's order", async () => {
    const asha = await customerClient(app), ben = await customerClient(app, "Ben");
    expect((await asha.send("GET", "/api/shop/offer")).body).toMatchObject({ canOrder: true, payBy: ["cash"] });
    expect((await order(asha, 1)).body.field).toBe("payBy");
    await openShop();
    expect((await asha.send("GET", "/api/shop/offer")).body).toMatchObject({ canOrder: true, payBy: ["mpesa", "cash"], availability: "available" });
    expect((await order(asha, 11)).body.field).toBe("trays");
    const { body } = await order(asha, 7);
    expect((await ben.send("GET", "/api/shop/offer")).body.availability).toBe("limited");
    expect((await ben.send("GET", `/api/shop/orders/${body.id}`)).status).toBe(404);
    expect((await ben.send("POST", `/api/shop/orders/${body.id}/claim`, { code: code(1) })).status).toBe(404);
    expect((await ben.send("POST", `/api/shop/orders/${body.id}/cancel`)).status).toBe(404);
    expect((await ben.send("GET", "/api/shop/orders")).body.orders).toEqual([]);
    expect((await order(asha, 1)).status).toBe(409); // one unpaid order at a time
  });
  it("holds eggs for a while, lets them go, and still takes a late payment", async () => {
    await openShop();
    const asha = await customerClient(app);
    const { body } = await order(asha, 10);
    expect((await counter()).free).toBe(0);
    await prisma.sale.update({ where: { id: body.id }, data: { reservedUntil: new Date(Date.now() - 1000) } });
    expect((await counter()).free).toBe(300);
    expect((await asha.send("GET", `/api/shop/orders/${body.id}`)).body.order.status).toBe("expired");
    expect((await sell(manager, 300, cash(4200))).status).toBe(201);

    expect((await asha.send("POST", `/api/shop/orders/${body.id}/claim`, { code: code(5) })).status).toBe(200);
    expect((await manager.send("GET", "/api/farm/orders")).body.orders[0]).toMatchObject({ status: "checking", claimedCode: code(5) });
    // No eggs are left, so it is up to the owner.
    expect((await manager.send("POST", `/api/farm/orders/${body.id}/pay`, { payments: mpesa(4200, 5) })).status).toBe(409);
  });
  it("releases nothing on the customer's word: staff take the payment, then hand over", async () => {
    await openShop();
    const asha = await customerClient(app), ben = await customerClient(app, "Ben");
    const { body } = await order(asha, 2);
    await asha.send("POST", `/api/shop/orders/${body.id}/claim`, { code: "tlt4 xk81 q1" });
    expect((await asha.send("POST", `/api/shop/orders/${body.id}/cancel`)).status).toBe(409);
    expect((await worker.send("POST", `/api/farm/orders/${body.id}/hand-over`)).status).toBe(409);
    expect((await worker.send("GET", "/api/farm/orders")).body.orders).toEqual([]);
    const other = await order(ben, 1);
    expect((await ben.send("POST", `/api/shop/orders/${other.body.id}/claim`, { code: code(1) })).status).toBe(409);

    expect((await manager.send("POST", `/api/farm/orders/${body.id}/pay`, { payments: mpesa(840) })).status).toBe(200);
    expect((await manager.send("POST", `/api/farm/orders/${body.id}/pay`, { payments: mpesa(840, 2) })).status).toBe(409);
    expect((await worker.send("POST", `/api/farm/orders/${body.id}/hand-over`)).status).toBe(200);
    expect((await asha.send("GET", `/api/shop/orders/${body.id}`)).body.order).toMatchObject({ status: "collected", invoice: "NAT-00001", total: 840 });

    const [payment] = (await owner.send("GET", "/api/farm/sales")).body.toCheck;
    expect((await owner.send("POST", `/api/farm/sales/payments/${payment.id}/verify`)).status).toBe(200);
    expect((await owner.send("GET", "/api/farm/sales")).body.toCheck).toEqual([]);
  });
});

describe("ordering online, paying cash at the farm", () => {
  it("works before there is a Till, keeps the eggs to the end of tomorrow, and staff take the cash", async () => {
    const asha = await customerClient(app);
    const { body } = await order(asha, 2, "cash");
    const mine = (await asha.send("GET", `/api/shop/orders/${body.id}`)).body.order;
    expect(mine).toMatchObject({ status: "awaiting_payment", payBy: "cash", total: 840 });
    expect(mine.reservedUntil).toBe(cashHoldUntil().toISOString());
    expect((await counter()).free).toBe(240);
    expect((await asha.send("POST", `/api/shop/orders/${body.id}/claim`, { code: code(1) })).status).toBe(409);
    expect((await order(asha, 1, "cash")).status).toBe(409); // one unpaid order at a time
    expect((await manager.send("GET", "/api/farm/orders")).body.orders[0]).toMatchObject({ payBy: "cash", status: "awaiting_payment" });
    expect((await worker.send("POST", `/api/farm/orders/${body.id}/hand-over`)).status).toBe(409);
    expect((await manager.send("POST", `/api/farm/orders/${body.id}/pay`, { payments: cash(840) })).status).toBe(200);
    expect((await worker.send("POST", `/api/farm/orders/${body.id}/hand-over`)).status).toBe(200);
    expect((await asha.send("GET", `/api/shop/orders/${body.id}`)).body.order).toMatchObject({ status: "collected", total: 840 });
  });
  it("lets the eggs go when nobody came", async () => {
    const asha = await customerClient(app);
    const { body } = await order(asha, 10, "cash");
    expect((await counter()).free).toBe(0);
    await prisma.sale.update({ where: { id: body.id }, data: { reservedUntil: new Date(Date.now() - 1000) } });
    expect((await counter()).free).toBe(300);
    expect((await asha.send("GET", `/api/shop/orders/${body.id}`)).body.order.status).toBe("expired");
  });
});

describe("customers", () => {
  it("adds them up, and gives a new PIN that signs the old one out", async () => {
    const asha = await customerClient(app);
    const [found] = (await manager.send("GET", "/api/farm/customers")).body.customers;
    await sell(manager, 60, cash(840), { customerId: found.id });
    expect((await manager.send("GET", "/api/farm/customers")).body.customers[0]).toMatchObject({ sales: 1, eggs: 60, spent: 840, hasAccount: true });
    expect((await manager.send("PUT", `/api/farm/customers/${found.id}`, { name: "Asha", phone: "0722 111 222", type: "shop" })).body.field).toBe("phone");
    expect((await manager.send("POST", `/api/farm/customers/${found.id}/pin`, { pin: "550271" })).status).toBe(200);
    expect((await asha.send("GET", "/api/shop/orders")).status).toBe(401);
    expect((await asha.send("POST", "/api/shop/auth/login", { phone: asha.phone, pin: "550271" })).status).toBe(200);
  });
});

describe("cash box and reports", () => {
  const close = (counted: number, takenOut: number, more: Entry = {}) => manager.send("POST", "/api/farm/closes", { id: uuid(), counted, takenOut, ...more });
  const spend = (amount: number, more: Entry = {}) => manager.send("POST", "/api/farm/expenses", { id: uuid(), happenedAt: ago(1), amount, category: "Transport", what: "Boda", paidFrom: "cash", ...more });
  const box = async () => (await manager.send("GET", "/api/farm/closes")).body;

  it("expects what was left, plus cash in, less cash out, and puts every late entry in one close", async () => {
    expect((await close(1000, 0)).status).toBe(201); // where the record starts
    await sell(manager, 30, cash(420));
    await sell(manager, 30, mpesa(420));
    const { body } = await spend(100);
    await spend(50, { paidFrom: "mpesa" });
    expect((await box()).box).toMatchObject({ opening: 1000, cashIn: 420, spent: 100, expected: 1320 });
    expect((await close(1300, 1000)).body.field).toBe("note");
    expect((await close(1300, 1000, { note: "20 short, change given wrong" })).status).toBe(201);
    // Entered after the close although it happened days ago, and an expense cancelled after its close.
    await sell(manager, 30, cash(420), { happenedAt: ago(5) });
    await manager.send("POST", `/api/farm/expenses/${body.id}/void`, { reason: "Not ours" });
    const now = await box();
    expect(now.box).toMatchObject({ opening: 300, cashIn: 420, spent: -100, expected: 820 });
    expect(now.closes[0]).toMatchObject({ expected: 1320, difference: -20, takenOut: 1000 });
  });
  it("tells the owner what came in since the first sale, less money given back, and what moved last", async () => {
    await sell(manager, 60, cash(840));
    const { body: bad } = await sell(manager, 30, mpesa(420));
    await owner.send("POST", `/api/farm/sales/${bad.id}/void`, { reason: "Wrong buyer", eggsBack: true });
    await spend(300);
    const { revenue, latest } = (await owner.send("GET", "/api/farm/reports/overview")).body;
    expect(revenue).toMatchObject({ total: 840, cash: 840, mpesa: 0, sales: 1, thisMonth: 840 });
    expect(new Date(revenue.since).getTime()).toBeGreaterThan(0);
    expect(latest.map((l: { kind: string; amount: number }) => [l.kind, l.amount]).sort()).toEqual([["in", 420], ["in", 840], ["refund", -420], ["spent", -300]]);
    expect((await manager.send("GET", "/api/farm/reports/overview")).status).toBe(403);
  });
  it("adds up money and eggs, and keeps longer reports for the owner", async () => {
    await sell(manager, 60, cash(840));
    await spend(300);
    const from = addDays(farmDay(), -6), to = farmDay();
    const { body } = await owner.send("GET", `/api/farm/reports?from=${from}&to=${to}`);
    expect(body.money).toMatchObject({ income: 840, spent: 300, left: 540 });
    expect(body.days).toHaveLength(7);
    expect(body.days.reduce((n: number, d: { cash: number }) => n + d.cash, 0)).toBe(840);
    expect(body.eggs.closing).toBe(await stock());
    expect((await manager.send("GET", `/api/farm/reports?from=${from}&to=${to}`)).status).toBe(403);
    expect((await manager.send("GET", "/api/farm/reports")).status).toBe(200);
    for (const bad of ["from=2026-02-31", "from=2020-01-01", "to=2020-01-01"]) expect((await owner.send("GET", `/api/farm/reports?${bad}`)).status, bad).toBe(422);
  });
});
