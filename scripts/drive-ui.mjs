// Mobile-viewport UI review driver. Usage:
//   node drive.mjs <email> <password> <outPrefix> <flow>
// flow: teacher | parent | admin
import { chromium } from "playwright-core";

const [email, password, prefix, flow] = process.argv.slice(2);
const BASE = "http://localhost:3000";
const SHOT_DIR = process.env.SHOT_DIR;

const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium-browser",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36",
});
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

async function shot(name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOT_DIR}/${prefix}-${name}.png` });
  console.log(`shot: ${prefix}-${name}`);
}

// Login
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await shot("00-login");
await page.fill('input[type="email"]', email);
await page.fill('input[type="password"]', password);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
await page.waitForLoadState("networkidle");
await shot("01-home");

if (flow === "teacher") {
  await page.click('a[href="/teacher/log"]');
  await page.waitForLoadState("networkidle");
  await shot("02-log-empty");
  // pick meal type
  await page.click('text=Хоол');
  await page.waitForTimeout(300);
  await shot("03-log-meal-all");
  // incident type
  await page.click('text=Мэдэгдэл');
  await page.waitForTimeout(300);
  await shot("04-log-incident");
  await page.goto(`${BASE}/teacher/attendance`, { waitUntil: "networkidle" });
  await shot("05-attendance");
  await page.goto(`${BASE}/teacher/messages`, { waitUntil: "networkidle" });
  await shot("06-messages");
  const thread = page.locator('a[href^="/messages/"]').first();
  if (await thread.count()) {
    await thread.click();
    await page.waitForLoadState("networkidle");
    await shot("07-chat");
  }
  await page.goto(`${BASE}/profile`, { waitUntil: "networkidle" });
  await shot("08-profile");
}

if (flow === "parent") {
  await page.waitForTimeout(800);
  await shot("02-home-full");
  await page.evaluate(() => window.scrollTo(0, 600));
  await shot("03-home-scrolled");
  await page.evaluate(() => window.scrollTo(0, 1400));
  await shot("04-home-scrolled2");
  // attendance history of first child
  const att = page.locator('a[href^="/parent/attendance/"]').first();
  if (await att.count()) {
    await att.click();
    await page.waitForLoadState("networkidle");
    await shot("05-attendance-history");
    await page.goBack();
  }
  await page.goto(`${BASE}/parent/messages`, { waitUntil: "networkidle" });
  await shot("06-messages");
  await page.goto(`${BASE}/parent/messages/new`, { waitUntil: "networkidle" });
  await shot("07-new-thread");
}

if (flow === "admin") {
  await page.evaluate(() => window.scrollTo(0, 500));
  await shot("02-admin-scrolled");
  await page.evaluate(() => window.scrollTo(0, 1200));
  await shot("03-admin-scrolled2");
  // open child edit sheet
  const edit = page.locator("text=Засах").nth(1);
  if (await edit.count()) {
    await edit.click();
    await page.waitForTimeout(400);
    await shot("04-child-sheet");
    await page.keyboard.press("Escape");
  }
  await page.goto(`${BASE}/admin/announcements`, { waitUntil: "networkidle" });
  await shot("05-announcements");
}

console.log("console-errors:", JSON.stringify(errors.slice(0, 6)));
await browser.close();
