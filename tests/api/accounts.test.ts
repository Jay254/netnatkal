import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addStaff, client, customerClient, emptyDatabase, makeApp, PASSWORD, PIN, prisma, staffClient } from "./helpers";

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
beforeEach(emptyDatabase);
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const login = (identifier: string, password: string) => ({ identifier, password });

describe("staff sign-in", () => {
  it("sets a cookie scripts can't read, sent only to the staff side, and stores only its hash", async () => {
    const staff = await addStaff("worker");
    const { cookie, body } = await client(app).send("POST", "/api/farm/auth/login", login(staff.phone!, PASSWORD));
    expect(cookie).toMatch(/^farm_session=.+; Path=\/api\/farm; .*HttpOnly; SameSite=Lax/);
    expect(JSON.stringify(body)).not.toContain("password\":");
    const token = cookie.split(";")[0].split("=")[1];
    expect(await prisma.staffSession.findUnique({ where: { id: token } })).toBeNull();
    expect(await prisma.staffSession.count()).toBe(1);
  });
  it("marks the cookie Secure when reached over https", async () => {
    const staff = await addStaff("worker");
    const res = await app.inject({ method: "POST", url: "/api/farm/auth/login", payload: login(staff.phone!, PASSWORD), headers: { "x-forwarded-proto": "https" } });
    expect(res.headers["set-cookie"]).toContain("; Secure");
  });
  it("locks out after 8 wrong passwords", async () => {
    const staff = await addStaff("worker");
    const c = client(app);
    for (let i = 0; i < 8; i++) expect((await c.send("POST", "/api/farm/auth/login", login(staff.phone!, "wrong"))).status).toBe(401);
    expect((await c.send("POST", "/api/farm/auth/login", login(staff.phone!, PASSWORD))).status).toBe(429);
  });
  it("lets them in with the new password the owner gives them, even after too many wrong ones", async () => {
    const owner = await staffClient(app, "owner");
    const staff = await addStaff("worker", { email: "locked@test.natnate" });
    const c = client(app);
    for (const name of [staff.phone!, staff.email!]) {
      for (let i = 0; i < 8; i++) await c.send("POST", "/api/farm/auth/login", login(name, "wrong"));
      expect((await c.send("POST", "/api/farm/auth/login", login(name, PASSWORD))).status).toBe(429);
    }
    expect((await owner.send("POST", `/api/farm/staff/${staff.id}/password`, { password: "a-fresh-password" })).status).toBe(200);
    for (const name of [staff.phone!, ` ${staff.email!.toUpperCase()} `]) {
      const { status, body } = await c.send("POST", "/api/farm/auth/login", login(name, "a-fresh-password"));
      expect(status).toBe(200);
      expect(body.user.mustChangePassword).toBe(true);
    }
  });
  it("ends at once when the owner turns the account off", async () => {
    const owner = await staffClient(app, "owner");
    const worker = await staffClient(app, "worker");
    expect((await worker.send("GET", "/api/farm/flock")).status).toBe(200);
    const { name, phone, id } = worker.staff;
    expect((await owner.send("PUT", `/api/farm/staff/${id}`, { name, phone, role: "worker", active: false })).status).toBe(200);
    expect((await worker.send("GET", "/api/farm/flock")).status).toBe(401);
    expect((await client(app).send("POST", "/api/farm/auth/login", login(phone!, PASSWORD))).status).toBe(403);
  });
  it("applies a new role at once", async () => {
    const owner = await staffClient(app, "owner");
    const manager = await staffClient(app, "manager");
    expect((await manager.send("GET", "/api/farm/settings/price")).status).toBe(200);
    const { name, phone, id } = manager.staff;
    await owner.send("PUT", `/api/farm/staff/${id}`, { name, phone, role: "worker", active: true });
    expect((await manager.send("GET", "/api/farm/settings/price")).status).toBe(403);
  });
  it("signs out other phones when the password changes, and signs out for good", async () => {
    const staff = await addStaff("manager");
    const [here, there] = [client(app), client(app)];
    for (const c of [here, there]) await c.send("POST", "/api/farm/auth/login", login(staff.phone!, PASSWORD));
    expect((await here.send("POST", "/api/farm/auth/password", { current: PASSWORD, next: "another-password" })).status).toBe(200);
    expect((await here.send("GET", "/api/farm/auth/session")).status).toBe(200);
    expect((await there.send("GET", "/api/farm/auth/session")).status).toBe(401);
    const old = here.cookie;
    await here.send("POST", "/api/farm/auth/logout");
    here.cookie = old;
    expect((await here.send("GET", "/api/farm/auth/session")).status).toBe(401);
  });
  it("ignores an expired session", async () => {
    const c = await staffClient(app, "manager");
    await prisma.staffSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await c.send("GET", "/api/farm/auth/session")).status).toBe(401);
  });
});

describe("managing staff", () => {
  it("adds staff who must choose their own password, and logs it without the password", async () => {
    const owner = await staffClient(app, "owner");
    const { status } = await owner.send("POST", "/api/farm/staff", { name: "Kiprop", role: "worker", phone: "+254712000111", email: "", password: "first-password" });
    expect(status).toBe(201);
    const c = client(app);
    expect((await c.send("POST", "/api/farm/auth/login", login("0712000111", "first-password"))).body.user).toMatchObject({ role: "worker", mustChangePassword: true });
    const log = await prisma.auditEvent.findFirstOrThrow({ where: { action: "Added staff" } });
    expect(JSON.stringify(log)).not.toMatch(/first-password|\$2b\$/);
  });
  it("explains a phone number that is taken", async () => {
    const owner = await staffClient(app, "owner");
    const other = await addStaff("worker");
    const { status, body } = await owner.send("POST", "/api/farm/staff", { name: "X", role: "worker", phone: other.phone, password: "first-password" });
    expect(status).toBe(409);
    expect(body.field).toBe("phone");
  });
  it("doesn't let an owner lock themselves out", async () => {
    const owner = await staffClient(app, "owner");
    const { name, phone, id } = owner.staff;
    expect((await owner.send("PUT", `/api/farm/staff/${id}`, { name, phone, role: "owner", active: false })).status).toBe(409);
    expect((await owner.send("PUT", `/api/farm/staff/${id}`, { name, phone, role: "worker", active: true })).status).toBe(409);
  });
});

describe("customers", () => {
  it("can only ever sign up as a customer", async () => {
    const c = client(app);
    const { status } = await c.send("POST", "/api/shop/auth/signup", { name: "Sly", phone: "0711111111", pin: PIN, privacy: true, role: "owner", type: "owner", active: true });
    expect(status).toBe(201);
    expect(await prisma.staff.count()).toBe(0);
    expect((await client(app).send("POST", "/api/farm/auth/login", login("0711111111", PIN))).status).toBe(401);
  });
  it("can't sign up without accepting the privacy notice, or twice with one number", async () => {
    const person = { name: "Asha", phone: "0711111112", pin: PIN };
    expect((await client(app).send("POST", "/api/shop/auth/signup", person)).status).toBe(422);
    expect((await client(app).send("POST", "/api/shop/auth/signup", { ...person, privacy: true })).status).toBe(201);
    expect((await client(app).send("POST", "/api/shop/auth/signup", { ...person, phone: "+254711111112", privacy: true })).status).toBe(409);
    expect(await prisma.customer.count()).toBe(1);
  });
  it("start with an empty record even when staff already know the number", async () => {
    const known = await prisma.customer.create({ data: { name: "Hotel", phone: "0711111113", type: "hotel" } });
    await client(app).send("POST", "/api/shop/auth/signup", { name: "Someone", phone: "0711111113", pin: PIN, privacy: true });
    const account = await prisma.customerAccount.findUniqueOrThrow({ where: { phone: "0711111113" } });
    expect(account.customerId).not.toBe(known.id);
  });
  it("change only their own details", async () => {
    const a = await customerClient(app, "Asha");
    const b = await customerClient(app, "Baraka");
    expect((await a.send("PUT", "/api/shop/me", { name: "Asha W", id: "x", phone: b.phone })).body.user).toEqual({ name: "Asha W", phone: a.phone });
    expect((await a.send("GET", "/api/shop/auth/session")).body.user.name).toBe("Asha W");
    expect((await b.send("GET", "/api/shop/auth/session")).body.user).toEqual({ name: "Baraka", phone: b.phone });
  });
  it("lock out after 5 wrong PINs", async () => {
    const { phone } = await customerClient(app);
    const c = client(app);
    for (let i = 0; i < 5; i++) expect((await c.send("POST", "/api/shop/auth/login", { phone, pin: "000001" })).status).toBe(401);
    expect((await c.send("POST", "/api/shop/auth/login", { phone, pin: PIN })).status).toBe(429);
  });
  it("get in with the new PIN staff set, even after too many wrong ones", async () => {
    const customer = await customerClient(app);
    const { id, phone } = await prisma.customer.findFirstOrThrow({ where: { account: { isNot: null } } });
    const c = client(app);
    for (let i = 0; i < 5; i++) await c.send("POST", "/api/shop/auth/login", { phone, pin: "739164" });
    expect((await c.send("POST", "/api/shop/auth/login", { phone, pin: PIN })).status).toBe(429);
    const manager = await staffClient(app, "manager");
    expect((await manager.send("POST", `/api/farm/customers/${id}/pin`, { pin: "204857" })).status).toBe(200);
    expect((await c.send("POST", "/api/shop/auth/login", { phone, pin: "204857" })).status).toBe(200);
    expect((await customer.send("GET", "/api/shop/auth/session")).status).toBe(401);
  });
  it("change their PIN with the old one", async () => {
    const c = await customerClient(app);
    expect((await c.send("POST", "/api/shop/me/pin", { current: "000001", next: "739154" })).status).toBe(422);
    expect((await c.send("POST", "/api/shop/me/pin", { current: PIN, next: "739154" })).status).toBe(200);
    expect((await client(app).send("POST", "/api/shop/auth/login", { phone: c.phone, pin: "739154" })).status).toBe(200);
  });
});
