// The HTML lies on top, see-through, and the browser does with it what browsers do. What one sees of
// that is the same, whoever draws the page.
import { expect, type Page, test } from "playwright/test";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame } from "./pictures";

const KEY = "chats/Chats";
const button = (page: Page, name: string): ReturnType<Page["locator"]> =>
  page.locator("#page").getByRole("button", { name, exact: true });
const field = (page: Page): ReturnType<Page["locator"]> =>
  page.locator("#page").getByRole("textbox", { name: "Write a message" });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, KEY);
});
/** A picture of what the engine draws, one of what the browser does, and the engine draws again. */
async function both(page: Page): Promise<{ engine: Buffer; html: Buffer }> {
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const engine = await page.screenshot({ caret: "hide" });
  await flip(page);
  await drawnBy(page, "HTML");
  const html = await page.screenshot({ caret: "hide" });
  await flip(page);
  await drawnBy(page, "Engine");
  return { engine, html };
}

test("shows what somebody types, with the focus in the field and without", async ({
  page,
}, info) => {
  const empty = await both(page);
  await expectSame(page, info, empty);
  await field(page).fill("On my way");
  const typing = await both(page);
  await expectSame(page, info, typing);
  expect(typing.html.equals(empty.html)).toBe(false);
  await field(page).blur();
  const typed = await both(page);
  await expectSame(page, info, typed);
  expect(typed.html.equals(typing.html)).toBe(false);
});

test("shows a button that somebody holds down, and the ring around the focus", async ({
  page,
}, info) => {
  const before = await both(page);
  await button(page, "New").focus();
  const ringed = await both(page);
  await expectSame(page, info, ringed);
  expect(ringed.engine.equals(before.engine)).toBe(false);
  await button(page, "New").hover();
  await page.mouse.down();
  const held = await both(page);
  await expectSame(page, info, held);
  expect(held.engine.equals(before.engine)).toBe(false);
  expect(held.engine.equals(ringed.engine)).toBe(false);
});

test("shows another page in the same place", async ({ page }, info) => {
  await page.evaluate(() => {
    location.hash = encodeURIComponent("one-chat/Chat phone|Drawer");
  });
  await expect(page.locator("#page").getByRole("dialog", { name: "Drawer" })).toBeVisible();
  const other = await both(page);
  await expectSame(page, info, other);
  await openPage(page, "one-chat/Chat phone|Drawer");
  expect((await both(page)).engine.equals(other.engine)).toBe(true);
});

test("follows the light, and the size of the window", async ({ page }, info) => {
  const before = await both(page);
  await page.emulateMedia({ colorScheme: "dark" });
  const dark = await both(page);
  await expectSame(page, info, dark);
  expect(dark.engine.equals(before.engine)).toBe(false);
  await page.setViewportSize({ width: 700, height: 500 });
  await expectSame(page, info, await both(page));
});
