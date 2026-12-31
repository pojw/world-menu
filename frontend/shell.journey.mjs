import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:5173";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
after(() => browser.close());

test("the vertical home page keeps its actions and navigation clear", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(origin);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  const about = page.getByRole("link", { name: "About the project" });
  assert.equal(await about.count(), 1);
  assert(await about.evaluate((el) => !!el.closest("footer")));
  const open = page.getByRole("link", { name: "Open the menu", exact: true });
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    const brand = await page
      .getByRole("link", { name: "World Menu" })
      .boundingBox();
    const cart = await page.getByRole("link", { name: "Cart" }).boundingBox();
    assert(brand.x + brand.width <= cart.x);
    if (width >= 390)
      assert(Math.abs(brand.x + brand.width / 2 - width / 2) < 1);
    const cover = await page.locator("main img").boundingBox();
    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    assert(cover.y + cover.height <= title.y);
    assert((await open.boundingBox()).y < height);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await open.click();
  await page.waitForURL(origin + "/menu");
});

test("an account rename survives reload and sign out returns home", async (t) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  await page.goto(origin + "/login");
  await page.getByLabel("Username").fill("demo-" + randomUUID().slice(0, 8));
  const login = page.waitForResponse((r) => r.url().endsWith("/dev/login"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const { access_token } = await (await login).json();
  try {
    const name = page.getByLabel("Display name", { exact: true });
    await name.fill("Traveller");
    await page.getByRole("button", { name: "Save display name" }).click();
    await page.getByRole("heading", { name: "Traveller" }).waitFor();
    await page.reload();
    assert.equal(await name.inputValue(), "Traveller");
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(origin + "/");
    await page.getByRole("link", { name: "Sign in", exact: true }).waitFor();
  } finally {
    await page.request.delete(origin + "/api/me", {
      headers: { Authorization: "Bearer " + access_token },
    });
  }
});

test("Explore reuses fresh menus and revalidates stale menus on return", async (t) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  await page.clock.install();

  let requests = 0;
  let finishRefresh;
  const allowRefresh = new Promise((resolve) => {
    finishRefresh = resolve;
  });
  await page.route("**/api/explore", async (route) => {
    const request = ++requests;
    if (request === 3) await allowRefresh;
    await route.fulfill({
      json: {
        menus: [
          {
            id: "test-menu",
            name: "Community menu " + request,
            visibility: "public",
            creator: null,
            items: [{ dish_id: "gyoza", quantity: 1 }],
          },
        ],
        next_cursor: null,
      },
    });
  });
  await page.goto(origin + "/explore");
  const menu = (n) =>
    page.getByRole("heading", { name: "Community menu " + n });
  await menu(1).waitFor();

  const explore = page.getByRole("link", { name: "Explore" });
  const home = page.getByRole("link", { name: "Home", exact: true });
  await home.click();
  await explore.click();
  await menu(1).waitFor();
  assert.equal(requests, 1);

  const refresh = page.getByRole("button", { name: "Refresh", exact: true });
  assert.equal(await refresh.innerText(), "");
  const refreshBox = await refresh.boundingBox();
  const currencyBox = await page.locator(".currency").boundingBox();
  assert(refreshBox.x + refreshBox.width < currencyBox.x);
  await refresh.click();
  await menu(2).waitFor();
  await page.clock.fastForward(5 * 60 * 1000 + 1000);
  await menu(2).waitFor();
  assert.equal(requests, 2);

  await home.click();
  try {
    await explore.click();
    await refresh.and(page.locator("[aria-busy=true]")).waitFor();
    await menu(2).waitFor();
  } finally {
    finishRefresh();
  }
  await menu(3).waitFor();
});

test("Explore loads more menus and keeps the list when a page fails", async (t) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  const entry = (id) => ({
    id,
    name: "Menu " + id,
    visibility: "public",
    creator: null,
    items: [{ dish_id: "gyoza", quantity: 1 }],
  });
  let attempts = 0;
  await page.route("**/api/explore*", async (route) => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    if (!cursor)
      return route.fulfill({
        json: { menus: [entry("a"), entry("b")], next_cursor: "n+x=" },
      });
    assert.equal(cursor, "n+x=");
    // The client retries by itself, so fail until the test allows the page.
    if (!attempts) return route.fulfill({ status: 503, json: {} });
    await route.fulfill({
      json: { menus: [entry("b"), entry("c")], next_cursor: null },
    });
  });
  await page.goto(origin + "/explore");
  const headings = page.locator(".collection h2");
  await headings.nth(1).waitFor();
  const more = page.getByRole("button", { name: "Show more menus" });
  await more.click();
  await page.getByText("Couldn’t load more menus").waitFor();
  assert.equal(await headings.count(), 2);
  attempts = 1;
  await more.click();
  await page.getByRole("heading", { name: "Menu c" }).waitFor();
  assert.deepEqual(await headings.allInnerTexts(), [
    "Menu a",
    "Menu b",
    "Menu c",
  ]);
  assert.equal(await more.count(), 0);
});

test("a signed-in reader can report a menu from Explore", async (t) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  const login = async () => {
    const response = await page.request.post(origin + "/api/dev/login", {
      data: { username: "demo-" + randomUUID().slice(0, 8) },
    });
    const { access_token } = await response.json();
    return { Authorization: "Bearer " + access_token };
  };
  const author = await login();
  let reader;
  try {
    const name = "Reported " + randomUUID().slice(0, 8);
    await page.request.post(origin + "/api/menus", {
      headers: author,
      data: {
        name,
        visibility: "public",
        items: [{ dish_id: "gyoza", quantity: 1 }],
      },
    });
    await page.goto(origin + "/login");
    await page.getByLabel("Username").fill("demo-" + randomUUID().slice(0, 8));
    const signedIn = page.waitForResponse((r) =>
      r.url().endsWith("/dev/login"),
    );
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    reader = {
      Authorization: "Bearer " + (await (await signedIn).json()).access_token,
    };
    await page.getByRole("link", { name: "Explore" }).click();
    const entry = page.locator(".collection").filter({ hasText: name });
    await entry.getByRole("button", { name: "Report", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Report menu" });
    const reason = dialog.getByLabel("What is wrong with this menu?");
    assert(await reason.evaluate((el) => el === document.activeElement));
    await reason.fill("Rude title");
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    const sent = page.waitForResponse((r) => r.url().endsWith("/report"));
    await dialog.getByRole("button", { name: "Send report" }).click();
    assert.equal((await sent).status(), 204);
    await page.getByText("Report sent").waitFor();
    assert.equal(await dialog.count(), 0);
  } finally {
    for (const headers of [author, reader])
      if (headers) await page.request.delete(origin + "/api/me", { headers });
  }
});
