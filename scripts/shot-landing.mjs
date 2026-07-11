// One-off: screenshot the marketing landing in a mobile viewport.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const dev = spawn("./node_modules/.bin/next", ["dev", "-p", "3005"], {
  stdio: "ignore",
});
const SHOT_DIR = process.env.SHOT_DIR;

for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch("http://localhost:3005/");
    if (r.ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 1000));
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await (
  await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
  })
).newPage();
await page.goto("http://localhost:3005/", { waitUntil: "networkidle" });
await page.screenshot({ path: `${SHOT_DIR}/landing-1.png` });
await page.evaluate(() => window.scrollTo(0, 1500));
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOT_DIR}/landing-2.png` });
await page.evaluate(() => window.scrollTo(0, 3400));
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOT_DIR}/landing-3.png` });
await browser.close();
dev.kill();
console.log("done");
process.exit(0);
