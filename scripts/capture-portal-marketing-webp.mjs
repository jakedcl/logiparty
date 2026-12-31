/**
 * Refresh public/marketing/client-portal.webp from the live Northline public demo.
 * Viewport 2048×1280 (matches dashboard / job-detail / inventory marketing shots).
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public/marketing/client-portal.webp");
const DEMO_ORIGIN = process.env.PUBLIC_DEMO_ORIGIN ?? "https://try.logiparty.com";

mkdirSync(dirname(OUT), { recursive: true });

const launchOpts = {
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
};
if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
  launchOpts.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
}
const browser = await chromium.launch(launchOpts);

const page = await browser.newPage({
  viewport: { width: 2048, height: 1280 },
  deviceScaleFactor: 1,
});

const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});

await page.goto(`${DEMO_ORIGIN}/demo/launch`, {
  waitUntil: "networkidle",
  timeout: 120_000,
});
await page.getByRole("button", { name: "Start demo" }).click();
await page.waitForURL(/\/(dashboard|portal)/, { timeout: 120_000 });

const switchRole = page.locator("summary", { hasText: /^Switch role$/i }).first();
await switchRole.waitFor({ state: "visible", timeout: 60_000 });
await switchRole.click();

const clientOption = page
  .getByRole("button", { name: /Alex — Summit client/i })
  .first();
await clientOption.waitFor({ state: "visible", timeout: 15_000 });
await clientOption.click();

await page.waitForURL(/\/portal/, { timeout: 60_000 });
await page.waitForLoadState("networkidle");
await page.waitForTimeout(1200);

await page.screenshot({ path: OUT, type: "webp", fullPage: false });
console.log(`Wrote ${OUT}`);

if (consoleErrors.length) {
  console.warn("Console errors during capture:", consoleErrors.slice(0, 8));
}

await browser.close();