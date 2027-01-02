import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { guardRoutes, type Access } from "@server/middleware/access";
import { addStaff, client, customerClient, emptyDatabase, makeApp, PASSWORD, prisma, staffClient, type Client } from "./helpers";

/*
 * Who may reach what. This list is written by hand on purpose: a new route, or a change of audience,
 * fails here until someone has decided it.
 */
const STAFF = ["owner", "manager", "worker"];
const EXPECTED: Record<string, Access | string[]> = {
  "GET /health": "public",
  "POST /api/farm/auth/login": "public",
  "POST /api/farm/auth/logout": "public",
  "POST /api/farm/auth/forgot-password/request": "public",
  "POST /api/farm/auth/forgot-password/verify": "public",
  "POST /api/farm/auth/forgot-password/reset": "public",
  "GET /api/farm/auth/session": STAFF,
  "POST /api/farm/auth/password": STAFF,
  "GET /api/farm/auth/account": STAFF,
  "POST /api/farm/auth/sign-out-others": STAFF,
  "DELETE /api/farm/auth/sessions/:id": STAFF,
  "PUT /api/farm/auth/photo": STAFF,
  "DELETE /api/farm/auth/photo": STAFF,
  "GET /api/farm/staff/": ["owner"],
  "POST /api/farm/staff/": ["owner"],
  "PUT /api/farm/staff/:id": ["owner"],
  "POST /api/farm/staff/:id/password": ["owner"],
  "GET /api/farm/staff/:id/photo": STAFF,
  "PUT /api/farm/staff/:id/photo": ["owner"],
  "DELETE /api/farm/staff/:id/photo": ["owner"],
  "GET /api/farm/flock/": STAFF,
  "GET /api/farm/flock/groups/:id/history": STAFF,
  "POST /api/farm/flock/groups": ["owner", "manager"],
  "PUT /api/farm/flock/groups/:id": ["owner", "manager"],
  "POST /api/farm/flock/places": ["owner", "manager"],
  "PUT /api/farm/flock/places/:id": ["owner", "manager"],
  "POST /api/farm/flock/events": STAFF,
  "POST /api/farm/flock/events/:id/void": ["owner", "manager"],
  "GET /api/farm/eggs/": STAFF,
  "GET /api/farm/eggs/days/:day": STAFF,
  "POST /api/farm/eggs/collections": STAFF,
  "POST /api/farm/eggs/out": STAFF,
  "POST /api/farm/eggs/counts": ["owner", "manager"],
  "GET /api/farm/eggs/table": STAFF,
  "POST /api/farm/eggs/held": ["owner", "manager"],
  "GET /api/farm/reports/workbook": ["owner"],
  "GET /api/farm/reports/overview": ["owner"],
  "GET /api/farm/health/": STAFF,
  "POST /api/farm/health/photos": STAFF,
  "GET /api/farm/health/photos/:id": STAFF,
  "POST /api/farm/health/batches": ["owner", "manager"],
  "PUT /api/farm/health/batches/:id": ["owner", "manager"],
  "PUT /api/farm/health/batches/:id/reminders": ["owner"],
  "POST /api/farm/health/products": ["owner", "manager"],
  "PUT /api/farm/health/products/:id": ["owner", "manager"],
  "POST /api/farm/health/products/:id/approve": ["owner"],
  "POST /api/farm/health/treatments": STAFF,
  "POST /api/farm/health/treatments/:id/void": ["owner", "manager"],
  "POST /api/farm/health/treatments/:id/withdrawal": ["owner"],
  "POST /api/farm/eggs/:id/approval": ["owner", "manager"],
  "POST /api/farm/eggs/:id/void": ["owner", "manager"],
  "GET /api/farm/settings/price": ["owner", "manager"],
  "POST /api/farm/settings/price": ["owner"],
  "GET /api/farm/settings/business": ["owner", "manager"],
  "PUT /api/farm/settings/business": ["owner"],
  "GET /api/farm/settings/counting": ["owner", "manager"],
  "POST /api/farm/settings/counting": ["owner"],
  "GET /api/farm/settings/checklist": ["owner"],
  "GET /api/farm/settings/activity": ["owner"],
  "GET /api/farm/sales/counter": ["owner", "manager"],
  "GET /api/farm/sales/": ["owner", "manager"],
  "GET /api/farm/sales/:id": ["owner", "manager"],
  "POST /api/farm/sales/": ["owner", "manager"],
  "POST /api/farm/sales/:id/void": ["owner"],
  "POST /api/farm/sales/payments/:id/verify": ["owner"],
  "GET /api/farm/orders/": STAFF,
  "POST /api/farm/orders/:id/ready": STAFF,
  "POST /api/farm/orders/:id/hand-over": STAFF,
  "POST /api/farm/orders/:id/pay": ["owner", "manager"],
  "POST /api/farm/orders/:id/cancel": ["owner", "manager"],
  "GET /api/farm/customers/": ["owner", "manager"],
  "GET /api/farm/customers/:id": ["owner", "manager"],
  "POST /api/farm/customers/": ["owner", "manager"],
  "PUT /api/farm/customers/:id": ["owner", "manager"],
  "POST /api/farm/customers/:id/pin": ["owner", "manager"],
  "GET /api/farm/stores/": STAFF,
  "POST /api/farm/stores/items": ["owner", "manager"],
  "PUT /api/farm/stores/items/:id": ["owner", "manager"],
  "POST /api/farm/stores/movements": STAFF,
  "POST /api/farm/stores/movements/:id/void": ["owner", "manager"],
  "GET /api/farm/suppliers/": ["owner", "manager"],
  "POST /api/farm/suppliers/": ["owner", "manager"],
  "PUT /api/farm/suppliers/:id": ["owner", "manager"],
  "GET /api/farm/purchases/": ["owner", "manager"],
  "POST /api/farm/purchases/": ["owner", "manager"],
  "POST /api/farm/purchases/:id/receive": ["owner", "manager"],
  "POST /api/farm/purchases/:id/pay": ["owner", "manager"],
  "POST /api/farm/purchases/:id/cancel": ["owner", "manager"],
  "GET /api/farm/expenses/": ["owner", "manager"],
  "POST /api/farm/expenses/": ["owner", "manager"],
  "POST /api/farm/expenses/:id/void": ["owner", "manager"],
  "GET /api/farm/closes/": ["owner", "manager"],
  "POST /api/farm/closes/": ["owner", "manager"],
  "GET /api/farm/reports/": ["owner", "manager"],
  "GET /api/farm/reports/waiting": ["owner", "manager"],
  "GET /api/farm/attendance/": STAFF,
  "POST /api/farm/attendance/start": STAFF,
  "POST /api/farm/attendance/end": STAFF,
  "PUT /api/farm/attendance/:staffId/:day": ["owner", "manager"],
  "GET /api/shop/orders": "customer",
  "GET /api/shop/orders/:id": "customer",
  "POST /api/shop/orders": "customer",
  "POST /api/shop/orders/:id/claim": "customer",
  "POST /api/shop/orders/:id/cancel": "customer",
  "GET /api/shop/offer": "public",
  "POST /api/shop/auth/signup": "public",
  "POST /api/shop/auth/login": "public",
  "POST /api/shop/auth/logout": "public",
  "GET /api/shop/auth/session": "customer",
  "PUT /api/shop/me": "customer",
  "POST /api/shop/me/pin": "customer",
};
const guarded = Object.entries(EXPECTED).filter(([, access]) => access !== "public");

let app: FastifyInstance;
const people: Record<string, Client> = {};

/** The routes Fastify really has, from its own printout. */
function registered(instance: FastifyInstance): string[] {
  const stack: string[] = [];
  return instance.printRoutes({ commonPrefix: false }).split("\n").flatMap((line) => {
    const m = /^((?:│ {3}| {4})*)(?:├── |└── )(\S+)(?: \(([A-Z, ]+)\))?/.exec(line);
    if (!m) return [];
    const depth = m[1].length / 4;
    stack.length = depth;
    stack.push(m[2]);
    return (m[3] ?? "").split(", ").filter((x) => x && x !== "HEAD").map((method) => `${method} ${stack.join("")}`);
  });
}

beforeAll(async () => {
  app = await makeApp();
  await app.ready();
  await emptyDatabase();
  for (const role of ["owner", "manager", "worker"] as const) people[role] = await staffClient(app, role);
  people.customer = await customerClient(app);
  people.nobody = client(app);
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("access", () => {
  it("covers every route the server has", () => {
    const tidy = (r: string) => r.replace(/\/$/, "");
    const found = registered(app).map(tidy).filter((r) => !r.endsWith("*")).sort();
    expect([...new Set(found)]).toEqual(Object.keys(EXPECTED).map(tidy).sort());
  });

  // The real cookie of each person, sent to the other side too: the server must refuse, not rely on cookie paths.
  describe.each(["nobody", "customer", "worker", "manager", "owner"])("as %s", (person) => {
    it.each(guarded)("%s", async (route, access) => {
      const [method, url] = route.split(" ");
      // Signing out or changing passwords for real is covered elsewhere; an empty body is refused after the access check.
      const { status, body } = await people[person].send(method, url.replace(/:\w+/, "none"), method === "GET" ? undefined : {});
      const allowed = access === "customer" ? person === "customer" : (access as string[]).includes(person);
      if (allowed) expect([200, 404, 409, 422], JSON.stringify(body)).toContain(status);
      else expect(status, JSON.stringify(body)).toBe(["nobody", "customer"].includes(person) || access === "customer" ? 401 : 403);
    });
  });

  it("refuses to start with a route that doesn't say who may use it", () => {
    const bare = Fastify();
    guardRoutes(bare);
    expect(() => bare.get("/api/farm/forgotten", async () => "oops")).toThrow(/who may use it/);
    expect(() => bare.get("/api/shop/flock", { config: { access: ["owner"] } }, async () => "oops")).toThrow(/wrong side/);
  });

  it("refuses requests sent from another website", async () => {
    const res = await app.inject({ method: "POST", url: "/api/farm/auth/logout", headers: { origin: "https://evil.example", host: "farm.example" } });
    expect(res.statusCode).toBe(403);
    const same = await app.inject({ method: "POST", url: "/api/farm/auth/logout", headers: { origin: "https://farm.example", host: "farm.example" } });
    expect(same.statusCode).toBe(200);
  });

  it("holds back staff who still have the password the owner gave them", async () => {
    const staff = await addStaff("manager", { mustChangePassword: true });
    const c = client(app);
    await c.send("POST", "/api/farm/auth/login", { identifier: staff.phone, password: PASSWORD });
    expect((await c.send("GET", "/api/farm/flock")).status).toBe(403);
    expect((await c.send("GET", "/api/farm/auth/session")).body.user.mustChangePassword).toBe(true);
    expect((await c.send("POST", "/api/farm/auth/password", { current: PASSWORD, next: "my-own-password" })).status).toBe(200);
    expect((await c.send("GET", "/api/farm/flock")).status).toBe(200);
  });

  it("tells customers the price and nothing about the farm", async () => {
    const { body } = await people.customer.send("GET", "/api/shop/offer");
    expect(Object.keys(body).sort()).toEqual(["availability", "business", "canOrder", "payBy", "pricePerCrate"]);
    expect(Object.keys(body.business).sort()).toEqual(["location", "name", "phone"]);
  });
});
