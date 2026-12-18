import { defineConfig } from "@playwright/test";

// Another program may hold the usual port; E2E_PORT moves the tests elsewhere.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const env = {
  DATABASE_URL: "postgres://app_user:app_user@localhost:5433/alumni_e2e",
  DATABASE_ADMIN_URL: "postgres://alumni:alumni@localhost:5433/alumni_e2e",
  SESSION_SECRET: "e2e-secret",
  BASE_URL_SCHEME: "http",
  PUBLIC_PORT: String(PORT),
  EMAIL_DRIVER: "dev",
  STORAGE_DRIVER: "local",
  SEED_ADMIN_EMAIL: "admin@example.org",
  NEXT_DIST_DIR: ".next-e2e",
};

// One real browser against a production build with its own database.
// Chromium resolves *.localhost to this machine, so each site has its own address.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  reporter: [["list"]],
  use: { locale: "zh-CN", trace: "retain-on-failure" },
  webServer: [
    {
      command: `tsx db/migrate.ts --reset && tsx db/seed.ts && next build && next start -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/api/health`,
      env,
      timeout: 240_000,
      reuseExistingServer: false,
    },
    // The same build again, on an empty installation: a company, set up through the screens only (company.spec.ts).
    {
      command: `tsx tests/e2e/empty-start.ts && next start -p ${PORT + 1}`,
      url: `http://127.0.0.1:${PORT + 1}/api/health`,
      env: { ...env, DATABASE_URL: `${env.DATABASE_URL}_company`, DATABASE_ADMIN_URL: `${env.DATABASE_ADMIN_URL}_company`, PUBLIC_PORT: String(PORT + 1) },
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
