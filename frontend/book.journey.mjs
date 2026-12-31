import assert from "node:assert/strict";
import { after, test } from "node:test";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:5173";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
after(() => browser.close());

test("mobile page controls stay clear of keyboard focus", async (t) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  t.after(() => page.close());
  await page.goto(origin + "/menu/mx");
  const add = page.getByRole("button", { name: "Add Guacamole to cart" });
  await add.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await add.focus();
  await page.keyboard.press("Tab");
  const dish = page.getByRole("button", { name: /^Quesadilla/ });
  assert(await dish.evaluate((el) => el === document.activeElement));
  const { x, y, width, height } = await dish.boundingBox();
  const controls = await page
    .getByRole("button", { name: "Next page" })
    .boundingBox();

  assert(
    x + width <= controls.x ||
      y + height <= controls.y ||
      controls.y + controls.height <= y,
    `Keyboard focus ends at ${y + height}px under page controls at ${controls.y}px`,
  );
});

for (const width of [390, 1280]) {
  test(`reversing a page turn at ${width}px returns to the same page`, async (t) => {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion: "no-preference",
    });
    t.after(() => page.close());
    page.setDefaultTimeout(4000);
    await page.goto(origin + "/menu/us");
    await page.locator(".leaf").first().waitFor();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() =>
      document.getAnimations().some((a) => a.animationName === "lift"),
    );
    await page.keyboard.press("ArrowLeft");
    await page.waitForURL(origin + "/menu/us?page=1");
    await page.getByRole("region", { name: "United States, page 3" }).waitFor();
    assert.equal(
      await page.locator(".leaf").first().getAttribute("aria-label"),
      "United States, page 3",
    );
  });
}

test("country links open the right spread and Back closes its venue dialog", async (t) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  t.after(() => page.close());
  await page.goto(origin + "/menu");
  await page.getByRole("button", { name: "Japan", exact: true }).click();
  const japan = page.getByRole("region", { name: "Japan, page 9" });
  await japan.getByRole("button", { name: /^Gyoza/ }).click();
  await page.getByRole("button", { name: "Mexico", exact: true }).click();
  const mexico = page.getByRole("region", { name: "Mexico, page 1" });
  await mexico.getByRole("button", { name: "Find restaurants" }).click();
  const dialog = page.getByRole("dialog");
  assert.equal(await dialog.getByRole("link").count(), 2);
  await page.keyboard.press("ArrowRight");
  assert(await mexico.isVisible());
  await page.goBack();
  await japan.waitFor();
  assert.equal(await dialog.count(), 0);
  assert.equal(
    await japan
      .getByRole("button", { name: /^Gyoza/ })
      .getAttribute("aria-expanded"),
    "true",
  );
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
});

test("phone page buttons lift the outgoing page forward and restore it on back", async (t) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "no-preference",
  });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await page.goto(origin + "/menu/jp");
  for (const [name, face, direction] of [
    ["Next page", "old", "normal"],
    ["Previous page", "new", "reverse"],
  ]) {
    await page.getByRole("button", { name }).click();
    await page.waitForFunction(
      ([face, direction]) =>
        document
          .getAnimations()
          .some(
            (a) =>
              a.animationName === "lift" &&
              a.effect.pseudoElement === `::view-transition-${face}(verso)` &&
              a.effect.getTiming().direction === direction,
          ),
      [face, direction],
    );
    await page.waitForFunction(
      () => !document.getAnimations().some((a) => a.animationName === "lift"),
    );
  }
});
test("choosing the open country again does not turn the page", async (t) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "no-preference",
  });
  t.after(() => page.close());
  await page.goto(origin + "/menu/mx");
  const japan = page.getByRole("button", { name: "Japan", exact: true });
  await japan.click();
  await page.getByRole("region", { name: "Japan, page 9" }).waitFor();
  const turning = () =>
    document.getAnimations().some((a) => a.animationName === "lift");
  while (!(await page.evaluate(turning))) await page.waitForTimeout(20);
  while (await page.evaluate(turning)) await page.waitForTimeout(50);
  const entries = await page.evaluate(() => history.length);
  assert.equal(await japan.getAttribute("aria-disabled"), "true");
  // Playwright refuses to click disabled controls, a reader's mouse does not.
  await japan.click({ force: true });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(turning), false);
  assert.equal(await page.evaluate(() => history.length), entries);
});
for (const [width, height] of [
  [390, 844],
  [1280, 720],
]) {
  test(`long dishes and side controls fit at ${width}x${height}`, async (t) => {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    t.after(() => page.close());
    await page.goto(origin + "/menu/kr?page=2");
    await page.getByRole("button", { name: /^Korean fried chicken/ }).click();
    await page.evaluate(() => document.fonts.ready);
    const book = await page.locator(".book").boundingBox();
    // Desktop fits the window. Phones scroll so the dish stays large.
    if (width >= 760) assert(book.y + book.height <= height);
    else
      assert((await page.locator(".open .plate").boundingBox()).height >= 160);
    for (const name of ["Previous page", "Next page"]) {
      const arrow = await page.getByRole("button", { name }).boundingBox();
      assert(arrow.x >= 0 && arrow.x + arrow.width <= width);
      // The phone book is taller than the screen, so its arrows stay in view.
      const middle = width < 760 ? height / 2 : book.y + book.height / 2;
      assert(Math.abs(arrow.y + arrow.height / 2 - middle) < 1);
    }
  });
}
