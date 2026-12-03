/**
 * Capture tenant branded 404 (authenticated).
 * npx playwright install chromium && npx tsx scripts/capture-tenant-404-screenshot.ts
 */
import { chromium } from "playwright";
import { loadEnvLocal } from "../lib/env/load-env-local";
import { requireSeedPassword } from "../lib/db/seed-password";

async function main() {
  loadEnvLocal();
  const seedPassword = requireSeedPassword();
  const BASE = "http://nydac.localhost:3000";
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  const csrfRes = await context.request.get(`${BASE}/api/auth/csrf`);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  await context.request.post(`${BASE}/api/auth/callback/credentials`, {
    form: {
      csrfToken,
      email: "ed@test.test",
      password: seedPassword,
      orgSlug: "nydac",
      redirect: "false",
      callbackUrl: `${BASE}/dashboard`,
    },
  });

  await page.goto(`${BASE}/this-route-does-not-exist-qa`, {
    waitUntil: "networkidle",
  });
  await page.getByText("Page not found").waitFor({ timeout: 15000 });
  await page.screenshot({
    path: "docs/internal/screenshots/tenant-404.png",
  });
  await browser.close();
  console.log("saved docs/internal/screenshots/tenant-404.png");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
