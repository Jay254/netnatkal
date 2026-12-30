import { execSync } from "node:child_process";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";
import { testDatabaseUrl } from "../test-database";
import { OWNER } from "./people";

/** An empty farm with one owner and the demo data. */
export default async function setup() {
  const url = testDatabaseUrl();
  const env = { ...process.env, NODE_ENV: "test" as const, DATABASE_URL: url, DIRECT_URL: url };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  const prisma = new PrismaClient({ datasourceUrl: url });
  await prisma.$executeRaw`TRUNCATE staff, customers, flock_groups, places, prices, counting_modes, audit_events, sales, items, suppliers, purchases, expenses, cash_closes, number_series, attendance, health_products, photos CASCADE`;
  await prisma.businessDetails.update({ where: { id: 1 }, data: { phone: null, location: null, kraPin: null, vetName: null, vetPhone: null, till: "123456" } });
  await prisma.staff.create({ data: { name: OWNER.name, phone: OWNER.phone, role: "owner", password: await bcrypt.hash(OWNER.password, 4) } });
  await prisma.$disconnect();
  execSync("npm run demo:load", { env, stdio: "pipe" });
}
