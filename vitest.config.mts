import path from "node:path";
import { defineConfig } from "vitest/config";

const at = (dir: string) => path.resolve(import.meta.dirname, dir);

export default defineConfig({
  resolve: { alias: { "@server": at("src/server"), "@shared": at("src/shared") } },
  test: {
    include: ["tests/{unit,api}/**/*.test.ts"],
    globalSetup: "tests/setup-database.ts",
    setupFiles: "tests/use-test-database.ts",
    fileParallelism: false, // the API tests share one database
    testTimeout: 20_000,
    hookTimeout: 40_000,
  },
});
