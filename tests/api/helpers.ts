import crypto from "node:crypto";
import bcrypt from "bcrypt";
import type { FastifyInstance } from "fastify";
import type { Role } from "@shared/schemas";
import { buildApp } from "@server/app";
import { customerSessions, staffSessions } from "@server/middleware/access";
import prisma from "@server/services/prisma";

export { prisma };
export const PASSWORD = "a-good-password";
export const PIN = "482915";

/** Every route the app has, as registered. */
export type RouteInfo = { method: string; url: string };
export const makeApp = () => buildApp(() => undefined);

export async function emptyDatabase() {
  const tables = ["treatments", "health_rules", "health_products", "photos", "flock_batches", "payments", "expenses", "cash_closes", "item_movements", "purchase_lines", "purchases", "items", "suppliers", "attendance", "number_series", "sales", "collections", "egg_movements", "flock_events", "places", "flock_groups", "prices", "counting_modes", "customer_sessions", "customer_accounts", "customers", "password_resets", "staff_sessions", "staff", "audit_events", "failed_attempts"];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} CASCADE`);
  await prisma.businessDetails.update({ where: { id: 1 }, data: { name: "Netnat & Kal Limited", phone: null, location: null, kraPin: null, till: null, vetName: null, vetPhone: null } });
  staffSessions.forget();
  customerSessions.forget();
}

let hash: string | undefined;
let phones = 10_000_000;
export async function addStaff(role: Role, extra: { mustChangePassword?: boolean; email?: string } = {}) {
  hash ??= await bcrypt.hash(PASSWORD, 4);
  const phone = `07${phones++}`;
  return prisma.staff.create({ data: { name: `Test ${role}`, phone, role, password: hash, ...extra } });
}

type Body = Record<string, unknown>;
// The tests check whatever comes back, so its shape is left open.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Client = { send: (method: string, url: string, body?: Body) => Promise<{ status: number; body: any; cookie: string }>; cookie: string };

export function client(app: FastifyInstance): Client {
  const self: Client = {
    cookie: "",
    async send(method, url, body) {
      const res = await app.inject({ method: method as "GET", url, payload: body, headers: self.cookie ? { cookie: self.cookie } : {} });
      const set = String(res.headers["set-cookie"] ?? "");
      if (set) self.cookie = set.split(";")[0];
      return { status: res.statusCode, body: !res.body ? null : String(res.headers["content-type"]).includes("json") ? res.json() : res.rawPayload, cookie: set };
    },
  };
  return self;
}

export async function staffClient(app: FastifyInstance, role: Role) {
  const staff = await addStaff(role);
  const c = client(app);
  const { status } = await c.send("POST", "/api/farm/auth/login", { identifier: staff.phone!, password: PASSWORD });
  if (status !== 200) throw new Error(`Could not sign in as ${role}: ${status}`);
  return { ...c, send: c.send, staff };
}

export async function customerClient(app: FastifyInstance, name = "Asha Buyer") {
  const phone = `01${phones++}`;
  const c = client(app);
  const { status, body } = await c.send("POST", "/api/shop/auth/signup", { name, phone, pin: PIN, privacy: true });
  if (status !== 201) throw new Error(`Could not sign up: ${status} ${JSON.stringify(body)}`);
  return Object.assign(c, { phone });
}

export const uuid = () => crypto.randomUUID();
