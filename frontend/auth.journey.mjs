// Requires both dev servers. No account is needed and no credentials leave the browser.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.goto("http://127.0.0.1:5173/login");
  await page.getByLabel("Username").waitFor();
  assert.equal(await page.getByLabel("Password").count(), 0);
  await page.getByRole("link", { name: "Sign in with Supabase" }).click();
  await page.waitForURL("http://127.0.0.1:5174/login");
  await page.getByLabel("Email").fill("example@example.invalid");
  await page.getByLabel("Password").fill("test-only-password");
  assert.equal(await page.getByLabel("Username").count(), 0);
  let target;
  await page.route("**/*", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    target = new URL(route.request().url());
    await route.fulfill({
      status: 400,
      json: { message: "Test rejection", code: "invalid_credentials" },
    });
  });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Test rejection" })
    .waitFor();
  assert(target.hostname.endsWith(".supabase.co"));
  assert.equal(target.pathname, "/auth/v1/token");
  assert.equal(target.searchParams.get("grant_type"), "password");
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Username").waitFor();
  await page.getByLabel("Email").waitFor();
  console.log(
    "Demo, Supabase login, intercepted password request and registration passed",
  );
} finally {
  await browser.close();
}
