import { testDatabaseUrl } from "./test-database";

const url = testDatabaseUrl();
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
process.env.LOG_LEVEL = "silent";
// No test may send a real email.
for (const key of ["MAIL_HOST", "MAIL_USERNAME", "MAIL_PASSWORD"]) process.env[key] = "";
