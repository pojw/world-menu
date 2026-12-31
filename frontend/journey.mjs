import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = "http://127.0.0.1:5173";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const owner = await browser.newPage({ reducedMotion: "reduce" });
const guest = await browser.newPage({
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
});
const account = "test-" + randomUUID().slice(0, 8);
const name = "Test menu " + account;
const errors = [];
for (const p of [owner, guest]) {
  p.setDefaultTimeout(5500);
  p.on("pageerror", (e) => errors.push(e.message));
}
const button = (p, n) => p.getByRole("button", { name: n, exact: true });
let token;
try {
  await owner.goto(origin + "/menu/jp");
  await owner.locator(".leaf .entry").nth(1).locator("button").first().click();
  assert.equal(await owner.locator(".leaf .open").count(), 2);
  await owner.locator(".leaf .open .round").first().click();
  // Adding must not collapse the selected dish or change its facing page.
  assert.deepEqual(await owner.locator(".open strong").allTextContents(), [
    "Gyoza",
    "Nigiri sushi",
  ]);
  await button(owner, "Mexico").click();
  await owner.locator(".leaf .open .round").first().click();
  await owner.getByLabel("Cart", { exact: true }).click();
  await owner.reload();
  await owner.getByLabel("Home currency").selectOption("GBP");
  await owner.locator(".total").getByText(/GBP/).waitFor();
  const increase = button(owner, "Increase Tacos al pastor");
  await increase.focus();
  await owner.keyboard.press("Enter");
  await owner
    .getByLabel("Tacos al pastor quantity")
    .filter({ hasText: "2" })
    .waitFor();
  await owner.locator(".total").getByText(/GBP/).waitFor();
  assert(
    await increase.evaluate((el) => el === document.activeElement),
    "Quantity controls retain focus during repricing",
  );
  await owner.getByText("Sign in to save a menu").click();
  await owner.getByLabel("Username").fill(account);
  const response = owner.waitForResponse((r) => r.url().endsWith("/dev/login"));
  await button(owner, "Sign in").click();
  token = (await (await response).json()).access_token;
  await owner.getByRole("heading", { name: account }).waitFor();
  await owner.getByLabel("Cart", { exact: true }).click();
  await owner.locator(".line").nth(1).waitFor();
  await button(owner, "Save as menu").click();
  await owner.locator("input[name=name]").fill(name);
  await owner.locator("dialog select").first().selectOption("public");
  await owner.locator("input[name=anonymous]").check();
  const created = owner.waitForResponse(
    (r) => r.url().endsWith("/menus") && r.request().method() === "POST",
  );
  await button(owner, "Save menu").click();
  const menu = await (await created).json();
  assert.equal(menu.creator, null);
  assert.equal(menu.items.length, 2);
  await guest.goto(origin + "/explore");
  const entry = guest.locator(".collection").filter({ hasText: name });
  await entry.getByText("Anonymous").waitFor();
  assert(!(await entry.innerText()).includes("Edit"));
  await guest.goto(origin + "/shared/" + menu.share_token);
  await guest.locator(".total").waitFor();
  await button(guest, "Add to cart").click();
  await guest.getByLabel("Cart", { exact: true }).click();
  await guest.locator(".line").nth(1).waitFor();
  await button(owner, "Edit").click();
  await owner.locator("dialog select").first().selectOption("private");
  const saved = owner.waitForResponse((r) => r.request().method() === "PATCH");
  await button(owner, "Save menu").click();
  const privateResponse = await saved;
  assert(privateResponse.ok());
  assert.equal((await privateResponse.json()).is_anonymous, true);
  assert.equal(
    (
      await guest.request.get(origin + "/api/shared/" + menu.share_token)
    ).status(),
    404,
  );
  await guest.goto(origin + "/menu/mx");
  await button(guest, "Next page").click();
  await guest.waitForURL(/page=2/);
  assert.equal(await guest.locator(".leaf").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Cart, guest merge, anonymous publication, copy, revocation and mobile navigation passed",
  );
} finally {
  if (token)
    await owner.request.delete(origin + "/api/me", {
      headers: { Authorization: "Bearer " + token },
    });
  await browser.close();
}
