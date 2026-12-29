import dotenv from "dotenv";

/** The tests empty their database, so it must be named as one. Never falls back to DATABASE_URL. */
export function testDatabaseUrl(): string {
  dotenv.config({ quiet: true });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL in .env to an empty database whose name ends in _test");
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("The name of the TEST_DATABASE_URL database must end in _test, because the tests delete everything in it");
  return url;
}
