import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/isolation/**/*.test.ts"],
    env: {
      SESSION_SECRET: "test-secret",
      TEST_DATABASE_ADMIN_URL: process.env.TEST_DATABASE_ADMIN_URL ?? "postgres://alumni:alumni@localhost:5433/alumni_test",
      TEST_DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://app_user:app_user@localhost:5433/alumni_test",
    },
    fileParallelism: false,
  },
});
