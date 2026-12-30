import { inflateRawSync } from "node:zlib";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, farmDay } from "@shared/time";
import { emptyDatabase, makeApp, prisma, staffClient, uuid } from "./helpers";

type Staff = Awaited<ReturnType<typeof staffClient>>;
let app: FastifyInstance;
let owner: Staff, manager: Staff;
beforeAll(async () => { app = await makeApp(); });
beforeEach(async () => {
  await emptyDatabase();
  [owner, manager] = await Promise.all([staffClient(app, "owner"), staffClient(app, "manager")]);
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const plain = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** The files in a zip, by its directory at the end, the way Excel reads it. */
function unzip(zip: Buffer) {
  const files: Record<string, string> = {};
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  let p = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const [size, name, start] = [zip.readUInt32LE(p + 20), zip.readUInt16LE(p + 28), zip.readUInt32LE(p + 42)];
    const path = zip.toString("utf8", p + 46, p + 46 + name);
    files[path] = inflateRawSync(zip.subarray(start + 30 + name, start + 30 + name + size)).toString("utf8");
    p += 46 + name;
  }
  return files;
}

async function workbook(days = 6) {
  const { status, body } = await owner.send("GET", `/api/farm/reports/workbook?from=${addDays(farmDay(), -days)}&to=${farmDay()}`);
  expect(status).toBe(200);
  const files = unzip(body);
  const strings = [...files["xl/sharedStrings.xml"].matchAll(/<si><t[^>]*>([\s\S]*?)<\/t><\/si>/g)].map((m) => plain(m[1]));
  const names = [...files["xl/workbook.xml"].matchAll(/<sheet name="([^"]+)"/g)].map((m) => plain(m[1]));
  /** What each cell shows. */
  const sheet = (name: string) => {
    const cells: Record<string, string | number> = {};
    for (const [, ref, attrs, inside] of files[`xl/worksheets/sheet${names.indexOf(name) + 1}.xml`].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = /<v>([\s\S]*)<\/v>/.exec(inside ?? "")?.[1];
      if (v !== undefined) cells[ref] = attrs.includes('t="s"') ? strings[Number(v)] : attrs.includes('t="str"') ? plain(v) : Number(v);
    }
    return cells;
  };
  /** The figure beside a label in the first column. */
  const beside = (name: string, label: string, column = "B") => {
    const cells = sheet(name);
    const at = Object.keys(cells).find((ref) => /^A\d/.test(ref) && cells[ref] === label);
    expect(at, `${name}: ${label}`).toBeDefined();
    return cells[at!.replace("A", column)];
  };
  return { files, strings, names, sheet, beside };
}

describe("the Excel report", () => {
  it("is for the owner, for a year at most, and leaves a line in the activity log", async () => {
    expect((await manager.send("GET", "/api/farm/reports/workbook")).status).toBe(403);
    expect((await owner.send("GET", "/api/farm/reports/workbook?from=2020-01-01")).status).toBe(422);
    await workbook();
    expect(await prisma.auditEvent.count({ where: { action: "Downloaded the Excel report", staffId: owner.staff.id } })).toBe(1);
  });

  it("is a whole workbook for a farm without any records", async () => {
    const { files, names, sheet, beside } = await workbook();
    expect(names).toHaveLength(33);
    expect(names.slice(0, 3)).toEqual(["Contents", "Insights", "Summary"]);
    expect(sheet("Sales").A5).toBe("No records yet.");
    expect(beside("Summary", "Sales")).toBeUndefined(); // the heading; the figure is on the next line
    expect(beside("Summary", "Money in")).toBe(0);
    for (const [path, content] of Object.entries(files)) if (path.endsWith(".xml")) expect(/undefined|NaN|Infinity|\[object/.test(content), path).toBe(false);
  });

  it("shows the same figures as the Reports page", async () => {
    await prisma.price.create({ data: { perCrate: 420, perLooseEgg: 14, effectiveFrom: new Date(Date.now() - 30 * 86_400_000), setById: owner.staff.id } });
    await owner.send("POST", "/api/farm/eggs/counts", { id: uuid(), counted: 1000, happenedAt: ago(9) });
    const sell = (eggs: number, payments: unknown) => manager.send("POST", "/api/farm/sales", { id: uuid(), happenedAt: ago(3), eggs, payments, handOver: true });
    await sell(74, [{ method: "cash", amount: 1036 }]);
    await sell(30, [{ method: "mpesa", amount: 420, code: "TLT4XK81Q1" }]);
    const { body: wrong } = await sell(60, [{ method: "cash", amount: 840 }]);
    await owner.send("POST", `/api/farm/sales/${wrong.id}/void`, { reason: "Wrong buyer", eggsBack: true });
    const expense = (amount: number, category: string) => manager.send("POST", "/api/farm/expenses", { id: uuid(), happenedAt: ago(2), amount, category, what: "Things", paidFrom: "cash" });
    await expense(300, "Transport");
    await expense(5000, "Feed");
    const { body: twice } = await expense(999, "Feed");
    await manager.send("POST", `/api/farm/expenses/${twice.id}/void`, { reason: "Twice" });

    const page = (await owner.send("GET", `/api/farm/reports?from=${addDays(farmDay(), -6)}&to=${farmDay()}`)).body;
    const { sheet, beside } = await workbook();
    expect(page.money).toMatchObject({ income: 1456, spent: 5300 });
    expect([beside("Summary", "Cash"), beside("Summary", "M-Pesa"), beside("Summary", "Given back"), beside("Summary", "Money in"), beside("Summary", "Spent"), beside("Summary", "Left over")])
      .toEqual([page.money.cash, page.money.mpesa, -page.money.refunds, page.money.income, -page.money.spent, page.money.left]);
    expect(Number(beside("Summary", "In the store at the end")) * 30).toBeCloseTo(page.eggs.closing, 3);
    expect(Number(beside("Summary", "Sold and handed over")) * 30).toBeCloseTo(page.eggs.sold, 3);
    expect([beside("Money", "Feed"), beside("Money", "Feed", "C")]).toEqual([1, 5000]);

    const daily = sheet("Daily Record");
    const rows = [5, 6, 7, 8, 9, 10, 11];
    expect(rows.map((r) => daily[`R${r}`])).toEqual(page.days.map((d: { cash: number; mpesa: number; refunds: number }) => d.cash + d.mpesa - d.refunds));
    expect(rows.map((r) => daily[`Q${r}`])).toEqual(page.days.map((d: { spent: number }) => d.spent));
    expect(Number(daily.L11) * 30).toBeCloseTo(page.eggs.closing, 3);
  });

  it("masks phones and emails, leaves out passwords, and keeps typed text as text", async () => {
    await prisma.customer.create({ data: { name: '=HYPERLINK("http://x") & <Sons> \u0007', phone: "0722123456" } });
    await prisma.staff.update({ where: { id: manager.staff.id }, data: { email: "somebody@example.com" } });
    const { files, sheet } = await workbook();
    const all = Object.values(files).join("\n");
    for (const secret of ["0722123456", "somebody@", owner.staff.phone!, owner.staff.password]) expect(all).not.toContain(secret);
    expect(sheet("Customers")).toMatchObject({ B5: '=HYPERLINK("http://x") & <Sons> ', D5: "07** *** 456" });
    expect(all).not.toContain("<f>HYPERLINK");
  });
});
