import { chromium } from "playwright-core";
const [email, password, prefix] = process.argv.slice(2);
const BASE = "http://localhost:3000";
const SHOT_DIR = process.env.SHOT_DIR;
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.goto(`${BASE}/login`);
await page.fill('input[type="email"]', email);
await page.fill('input[type="password"]', password);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
if (prefix === "admin2") {
  await page.waitForSelector("text=Бүлгүүд", { timeout: 30000 });
  await page.screenshot({ path: `${SHOT_DIR}/admin2-home.png` });
  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOT_DIR}/admin2-mid.png` });
  // open a child edit sheet
  const edits = page.locator("text=Засах");
  await edits.nth(2).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOT_DIR}/admin2-sheet.png` });
} else {
  await page.waitForSelector("text=Балчир бүлэг", { timeout: 30000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOT_DIR}/teacher2-room.png` });
}
console.log("done", prefix);
await browser.close();
