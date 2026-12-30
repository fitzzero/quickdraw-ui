// Somebody does something in the very moment in which the engine takes over the page. Nothing of that gets lost, because the HTML stays
// what it is: the engine only draws below it, and the browser stops doing so.
import { type CDPSession, expect, type Locator, test } from "playwright/test";
import { farthest, Later } from "./later";
import { focus, quiet, stops } from "./waits";

type Point = readonly [x: number, y: number];
/** Fingers on the glass. Only Chrome lets a test have some. */
const touch = (
  hand: CDPSession,
  type: "touchStart" | "touchMove" | "touchEnd",
  ...at: readonly Point[]
): Promise<unknown> =>
  hand.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: at.map(([x, y], id) => ({ x, y, id })),
  });
async function middleOf(box: Locator): Promise<Point> {
  const { x, y, width, height } = (await box.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return [x + width / 2, y + height / 2];
}
const scrolled = (list: Locator): Promise<number> => list.evaluate((view) => view.scrollTop);

test("no letter gets lost that somebody types", async ({ page }) => {
  const app = await Later.open(page);
  await app.play();
  await focus(app.field);
  app.come();
  // One after the other, until the engine draws the page, and then some more.
  let typed = "";
  for (let more = 8; more > 0; more -= Number((await app.drawn()).length > 0)) {
    const letter = String.fromCodePoint(97 + (typed.length % 26));
    await page.keyboard.type(letter);
    typed += letter;
  }
  await app.takesOver();
  await expect(app.field).toHaveValue(typed);
  expect((await app.now()).idea).toBe(typed);
  await expect(app.field).toBeFocused();
});

test("a word that is only half there goes on, as somebody writes it in Japanese", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test write like that");
  const app = await Later.open(page);
  await app.play();
  await focus(app.field);
  const hand = await page.context().newCDPSession(page);
  const write = (text: string): Promise<unknown> => {
    const { length } = text;
    return hand.send("Input.imeSetComposition", {
      ...{ text, selectionStart: length, selectionEnd: length },
    });
  };
  await write("に");
  await write("にほ");
  app.come();
  await app.takesOver();
  await expect(app.field).toHaveValue("にほ");
  await write("にほん");
  await expect(app.field).toHaveValue("にほん");
  await hand.send("Input.insertText", { text: "日本" });
  await expect(app.field).toHaveValue("日本");
  expect((await app.now()).idea).toBe("日本");
});

test("a finger that holds a button down presses it once", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test have fingers");
  const app = await Later.open(page);
  await app.play();
  const hand = await page.context().newCDPSession(page);
  await touch(hand, "touchStart", await middleOf(app.meToo("Soup")));
  app.come();
  await app.takesOver();
  await expect(app.dish("Soup")).toContainText("Soup9");
  await touch(hand, "touchEnd");
  await expect(app.dish("Soup")).toContainText("Soup10");
  expect(await app.failed()).toEqual([]);
});

test("a list goes on with the finger that scrolls it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test have fingers");
  const app = await Later.open(page);
  await app.play();
  const hand = await page.context().newCDPSession(page);
  const [x, y] = await middleOf(app.list);
  await touch(hand, "touchStart", [x, y]);
  await touch(hand, "touchMove", [x, y - 20]);
  await touch(hand, "touchMove", [x, y - 40]);
  await expect.poll(() => scrolled(app.list)).toBeGreaterThan(10);
  const at = await scrolled(app.list);
  app.come();
  await app.takesOver();
  expect(await scrolled(app.list)).toBe(at);
  await touch(hand, "touchMove", [x, y - 60]);
  await expect.poll(() => scrolled(app.list)).toBe(at + 20);
  await touch(hand, "touchEnd");
  // It has pressed nothing.
  expect((await app.now()).dishes.map(({ votes }) => votes)).toEqual([9, 8, 7, 6, 5, 4]);
});

test("a menu stays open, with whoever is in there", async ({ page }) => {
  const app = await Later.open(page);
  await app.play();
  const [more, remove] = [app.button("Options for Bread"), app.button("Remove")];
  await focus(more);
  await page.keyboard.press("Enter");
  await expect(remove).toBeFocused();
  await quiet(page);
  const stood = await app.places();
  app.come();
  await app.takesOver();
  expect(farthest(stood, await app.places())).toBe(0);
  await expect(remove).toBeFocused();
  // It's the same menu: Escape closes it, and whoever has opened it is back at its button.
  await page.keyboard.press("Escape");
  await expect(remove).toBeHidden();
  await expect(more).toBeFocused();
});

test("so does a dialog, and nobody gets behind it", async ({ page }) => {
  const app = await Later.open(page);
  await app.play();
  await app.button("Options for Bread").click();
  await app.button("Remove").click();
  const [dialog, yes] = [page.getByRole("dialog"), app.button("Yes")];
  await expect(yes).toBeFocused();
  await quiet(page);
  const stood = await app.places();
  app.come();
  await app.takesOver();
  expect(farthest(stood, await app.places())).toBe(0);
  await expect(yes).toBeFocused();
  const { dishes } = await app.now();
  const [x, y] = await middleOf(page.getByText("Soup", { exact: true }).first());
  await page.mouse.click(x, y);
  expect((await app.now()).dishes).toEqual(dishes);
  await app.set({ isAsking: true });
  await expect(dialog).toBeVisible();
  await focus(yes);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
});

test("where one has scrolled to, the cursor, marked words and a button that is held stay", async ({
  page,
}) => {
  const app = await Later.open(page);
  await app.play();
  await app.list.evaluate((view) => (view.scrollTop = 50));
  await stops(app.list);
  await focus(app.field);
  await page.keyboard.type("Pie");
  await page.keyboard.press("Shift+ArrowLeft");
  await app.meToo("Cake").hover();
  await page.mouse.down();
  const goesOn = async (): Promise<unknown> => ({
    at: await scrolled(app.list),
    field: await app.field.evaluate((one) => {
      const { value, selectionStart, selectionEnd } = one as HTMLInputElement;
      return [value, selectionStart, selectionEnd];
    }),
  });
  await quiet(page);
  const [before, stood] = [await goesOn(), await app.places()];
  expect(before).toEqual({ at: 50, field: ["Pie", 2, 3] });
  app.come();
  await app.takesOver();
  expect(await goesOn()).toEqual(before);
  // A button that somebody holds gives way a little, and only the engine shows that.
  expect(farthest(stood, await app.places())).toBeLessThanOrEqual(0.5);
  await page.mouse.up();
  await expect(app.dish("Cake")).toContainText("Cake8");
  expect(await app.failed()).toEqual([]);
});
