import net from "node:net";
import type { AddressInfo } from "node:net";
import type { PrismaClient } from "@prisma/client";
import { afterEach, describe, expect, it } from "vitest";
import { connect, isConnectionProblem, keepReady, noteUse, withWaits } from "@server/services/prisma";

/** Stands between the app and the test database, so the connection can be broken and mended. */
async function makeLine() {
  const real = new URL(process.env.DATABASE_URL!);
  const sockets = new Set<net.Socket>();
  let delay = 0;
  let opened = 0;
  const server = net.createServer((near) => {
    const keep = (s: net.Socket) => {
      sockets.add(s);
      s.on("error", () => s.destroy()).on("close", () => sockets.delete(s));
    };
    keep(near);
    opened++;
    setTimeout(() => {
      if (near.destroyed) return;
      const far = net.connect(Number(real.port) || 5432, real.hostname);
      keep(far);
      near.on("close", () => far.destroy());
      far.on("close", () => near.destroy());
      near.pipe(far).pipe(near);
    }, delay);
  });
  const listen = (port = 0) => new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  await listen();
  const { port } = server.address() as AddressInfo;
  const url = new URL(real);
  url.host = `127.0.0.1:${port}`;
  const drop = () => sockets.forEach((s) => s.destroy());
  return {
    url: url.toString(),
    drop,
    cut: () => new Promise<void>((done) => {
      server.close(() => done());
      drop();
    }),
    mend: () => listen(port),
    slow: (ms: number) => (delay = ms),
    opened: () => opened,
  };
}

let db: PrismaClient | undefined;
let line: Awaited<ReturnType<typeof makeLine>> | undefined;
const start = async () => {
  line = await makeLine();
  db = connect(line.url);
  return { line, db };
};
afterEach(async () => {
  await db?.$disconnect();
  await line?.cut();
});

describe("reaching the database", () => {
  it("waits for a connection slower than Prisma's own 5 seconds", async () => {
    const { line, db } = await start();
    line.slow(6_500);
    expect(await db.staff.count()).toBeGreaterThanOrEqual(0);
  });

  it("keeps trying through a short break, for reads, writes and transactions", async () => {
    const { line, db } = await start();
    await line.cut();
    setTimeout(() => void line.mend(), 1_500);
    let runs = 0;
    const [, , changed] = await Promise.all([
      db.staff.count(),
      db.passwordReset.deleteMany({ where: { id: "nobody" } }),
      db.$transaction(async (tx) => {
        runs++;
        return tx.passwordReset.deleteMany({ where: { id: "nobody" } });
      }),
    ]);
    expect(changed.count).toBe(0);
    expect(runs).toBe(1);
  });

  it("reads again when an idle connection was closed", async () => {
    const { line, db } = await start();
    await db.staff.count();
    line.drop();
    expect(await db.staff.count()).toBeGreaterThanOrEqual(0);
  });

  it("never runs a transaction's work twice", async () => {
    const { line, db } = await start();
    let runs = 0;
    const work = db.$transaction(async (tx) => {
      runs++;
      await tx.staff.count();
      line.drop();
      await tx.passwordReset.deleteMany({ where: { id: "nobody" } });
    });
    await expect(work).rejects.toThrow();
    expect(runs).toBe(1);
  });

  it("gives up in time to explain, and says it was the connection", async () => {
    const { line, db } = await start();
    await line.cut();
    const began = Date.now();
    const err = await db.staff.count().catch((e: unknown) => e);
    expect(isConnectionProblem(err)).toBe(true);
    expect(Date.now() - began).toBeLessThan(18_000);
    await line.mend();
  });

  it("opens the connections ahead, opens them again when lost, and rests when nobody is working", async () => {
    const { line, db } = await start();
    noteUse();
    const stop = keepReady(db, 500, 4_000);
    await expect.poll(line.opened, { timeout: 5_000 }).toBe(5);
    line.slow(5_000); // a new connection would now be noticed
    const began = Date.now();
    await Promise.all(Array.from({ length: 5 }, () => db.staff.count()));
    expect(Date.now() - began).toBeLessThan(3_000);
    line.slow(0);
    line.drop();
    noteUse();
    await expect.poll(line.opened, { timeout: 5_000 }).toBeGreaterThan(5);
    await new Promise((done) => setTimeout(done, 5_000));
    line.drop();
    const before = line.opened();
    await new Promise((done) => setTimeout(done, 1_500));
    expect(line.opened()).toBe(before);
    stop();
  });

  it("keeps waiting times the address already has", () => {
    expect(withWaits("postgresql://a:b@c/d?connect_timeout=3")).toContain("connect_timeout=3");
    expect(withWaits("postgresql://a:b@c/d?sslmode=require")).toMatch(/sslmode=require&connect_timeout=15&pool_timeout=15/);
  });
});
