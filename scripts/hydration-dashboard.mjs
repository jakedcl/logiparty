/**
 * Playwright check for React hydration errors on /dashboard.
 *
 * Usage (after `npm run dev` with TZ=UTC, or `npm run start` after build):
 *   TZ=UTC BASE_URL=https://try.logiparty.com node scripts/hydration-dashboard.mjs
 *   TZ=UTC BASE_URL=http://nydac.localhost:3000 HYDRATION_LOGIN_EMAIL=... HYDRATION_LOGIN_PASSWORD=... node scripts/hydration-dashboard.mjs
 *
 * Uses de-DE browser locale + America/New_York TZ to maximize SSR/CSR locale skew.
 */
import { chromium } from "playwright";

const baseUrl = process.env.BASE_URL ?? "http://nydac.localhost:3000";
const isPublicDemo =
  process.env.USE_DEMO_LAUNCH === "1" ||
  baseUrl.includes("try.logiparty.com") ||
  baseUrl.includes("northline-demo.localhost");
const email = process.env.HYDRATION_LOGIN_EMAIL ?? "ed@test.test";
const password =
  process.env.HYDRATION_LOGIN_PASSWORD ??
  process.env.SEED_PASSWORD ??
  "logiparty-demo";

async function reachDashboard(page) {
  if (isPublicDemo) {
    await page.goto(`${baseUrl}/demo/launch`, {
      waitUntil: "networkidle",
      timeout: 90_000,
    });
    await page.getByRole("button", { name: "Start demo" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 90_000 });
    return;
  }
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="email"], input[type="email"]', email);
  await page.fill('input[name="password"], input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

function attachHydrationListeners(page, bucket) {
  page.on("console", (msg) => {
    const text = msg.text();
    if (
      /hydration|Hydration|did not match|Text content does not match|Minified React error #418|#418/i.test(
        text
      )
    ) {
      bucket.push(`console: ${text}`);
    }
  });
  page.on("pageerror", (err) => {
    const text = err.message || String(err);
    if (/418|hydration|did not match/i.test(text)) {
      bucket.push(`pageerror: ${text}`);
    }
  });
}

async function collectHydrationIssues(page) {
  const errors = [];
  attachHydrationListeners(page, errors);
  await page.goto(`${baseUrl}/dashboard`, { waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  return errors;
}

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

async function main() {
  const browser = await chromium.launch();
  const allIssues = [];

  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        timezoneId: "America/New_York",
        locale: "de-DE",
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();
      try {
        await reachDashboard(page);
        const issues = await collectHydrationIssues(page);
        for (const line of issues) {
          allIssues.push(`[${vp.name}] ${line}`);
        }
      } finally {
        await context.close();
      }
    }

    if (allIssues.length > 0) {
      console.error("Hydration issues found:\n" + allIssues.join("\n"));
      process.exit(1);
    }
    console.log(
      `OK: no hydration errors on /dashboard (${baseUrl}, locale=de-DE, tz=America/New_York, ${VIEWPORTS.map((v) => v.name).join(" + ")})`
    );
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});