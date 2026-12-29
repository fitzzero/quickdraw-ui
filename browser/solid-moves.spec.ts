// Whatever happens around a thing that is up, nothing gets stuck in the air: its row glides away, its list scrolls, a dialog
// opens over it, it turns into something else, or the whole page gets another look.
import { expect, test } from "playwright/test";
import {
  boxOf,
  expectAlong,
  goTo,
  type Hatch,
  NAMES,
  open,
  pictures,
  pressed,
  raised,
  said,
  set,
  thingOf,
  WINDOW,
} from "./solid";

test.use({ viewport: WINDOW });
test.afterEach(async ({ page }) => expect(await said(page)).toEqual([]));

test("a row that glides away below the mouse goes back, and the one that comes there comes up", async ({
  page,
}) => {
  await open(page);
  const [left, top] = await boxOf(thingOf(page, "Ben"));
  await goTo(page, left + 90, top + 30);
  expect(await raised(page)).toEqual(["Ben"]);
  await pictures(page);
  await set(page, { things: ["Zoe", "Yan", ...NAMES] });
  await page.clock.runFor(1500);
  const all = await pictures(page);
  // On their way, all of them are where the browser has them, too.
  expectAlong(all);
  expect(all.some(({ raised: names }) => names.length > 1)).toBe(true);
  expect(await raised(page)).toEqual(["Yan"]);
  await set(page, { things: NAMES });
  await page.clock.runFor(1500);
  expectAlong(await pictures(page), { gone: 1 });
  expect(await raised(page)).toEqual(["Ben"]);
  // It goes altogether, and so it can't stay in the air.
  await set(page, { things: NAMES.filter((name) => name !== "Ben") });
  await page.clock.runFor(1500);
  const last = await pictures(page);
  expectAlong(last, { gone: 1 });
  expectAlong(last.slice(-1));
  expect(await raised(page)).toEqual(["Cleo"]);
});

test("a row that goes on in another list is still up, and one that glides away comes down", async ({
  page,
}) => {
  await open(page, { things: ["Ada", "Ben"], later: ["Zoe", "Yan"] });
  const [left, top] = await boxOf(thingOf(page, "Zoe"));
  await goTo(page, left + 90, top + 30);
  expect(await raised(page)).toEqual(["Zoe"]);
  await pictures(page);
  // It's the last of the first list now, and stands where it stood.
  await set(page, { things: ["Ada", "Ben", "Zoe"], later: ["Yan"] });
  await page.clock.runFor(1000);
  const all = await pictures(page);
  expectAlong(all);
  const places = all.map(({ drawn: [row] }) => row?.[1] ?? top);
  expect(Math.max(...places), String(places)).toBeLessThan(top - 4);
  expect(await raised(page)).toEqual(["Zoe"]);
  // It really is another row: only those of the first list have a button.
  await expect(thingOf(page, "Zoe").getByRole("button")).toHaveCount(1);
  // From there it glides away below the mouse, and Ben comes there.
  await set(page, { things: ["Ada"], later: ["Yan", "Ben", "Zoe"] });
  await page.clock.runFor(1500);
  const later = await pictures(page);
  expectAlong(later);
  expect(await raised(page)).toEqual(["Ben"]);
  // No thing was ever higher than one that is up, and Zoe came down by itself, not at once.
  const names = later.map(({ raised: up }) => up.join());
  expect(names.filter((name) => name.includes("Zoe")).length).toBeGreaterThan(2);
});

test("a row that somebody presses with a key goes elsewhere with them, and one sees all of it there", async ({
  page,
}) => {
  await open(page);
  const leo = thingOf(page, "Leo");
  await leo.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(leo).toBeFocused();
  await page.clock.runFor(200);
  const view = page.locator(".v").first();
  const [left, first] = await boxOf(view);
  // The mouse rests where the first row is going to be. Right now, another one is there.
  await goTo(page, left + 90, first + 40);
  await pictures(page);
  await page.keyboard.press("Enter");
  await set(page, { things: ["Leo", ...NAMES.slice(0, -1)] });
  await page.clock.runFor(1500);
  expectAlong(await pictures(page));
  await expect(leo).toBeFocused();
  expect(await raised(page)).toEqual(["Leo"]);
  // It's up, and the list doesn't cut it off: neither above nor its side below.
  const [, top] = await boxOf(leo);
  expect(top).toBeGreaterThan(first);
  // At the other end, the same.
  await page.keyboard.press("Enter");
  await set(page, { things: [...NAMES.slice(0, -1), "Leo"] });
  await page.clock.runFor(1500);
  await expect(leo).toBeFocused();
  const [, , , bottom] = await boxOf(leo);
  expect(bottom + 6).toBeLessThanOrEqual((await boxOf(view))[3]);
});

test("a button that turns into a field when it's pressed leaves nothing in the air", async ({
  page,
}) => {
  await open(page);
  const add = page.getByRole("button", { name: "New" });
  const [left, top, right, bottom] = await boxOf(add);
  await goTo(page, right - 20, bottom - 10);
  expect(await raised(page)).toEqual(["New"]);
  await page.mouse.down();
  await page.clock.runFor(100);
  await pictures(page);
  await page.mouse.up();
  await page.clock.runFor(1000);
  // Somebody goes on there, and it lies flat, as every field does.
  await expect(page.getByRole("textbox")).toBeFocused();
  expect(await raised(page)).toEqual([]);
  const last = (await pictures(page)).slice(-1);
  expect(last[0]?.drawn).toEqual([]);
  await page.keyboard.press("Escape");
  await page.clock.runFor(1000);
  // The button is back where it was, and comes up again, because the mouse still rests there.
  expect(await raised(page)).toEqual(["New"]);
  expectAlong((await pictures(page)).slice(-1));
  await goTo(page, 5, 300);
  expect(await boxOf(add)).toEqual([left, top, right, bottom]);
});

test("when a list scrolls below a mouse that rests, only what is there is up", async ({ page }) => {
  await open(page);
  const [left, top] = await boxOf(thingOf(page, "Ben"));
  await goTo(page, left + 90, top + 30);
  for (const [by, name] of [
    [80, "Cleo"],
    [240, "Ella"],
    [120, undefined],
    [0, "Ben"],
  ] as const) {
    await page
      .locator(".v")
      .first()
      .evaluate((view, to) => {
        view.scrollTop = to;
      }, by);
    // A browser says that it has scrolled with its next picture, whatever our clock says.
    await expect
      .poll(async () => {
        await page.clock.runFor(200);
        return raised(page);
      })
      .toEqual(name === undefined ? [] : [name]);
    expectAlong(await pictures(page));
  }
});

test("a dialog that opens over a row lets it go back, and so does another page", async ({
  page,
}) => {
  await open(page);
  const [left, top, right] = await boxOf(thingOf(page, "Ben"));
  await goTo(page, right - 150, top + 30);
  expect(await raised(page)).toEqual(["Ben"]);
  await set(page, { isAsking: true });
  await page.clock.runFor(500);
  expect(await raised(page)).toEqual([]);
  await set(page, { isAsking: false });
  await page.clock.runFor(500);
  expect(await raised(page)).toEqual(["Ben"]);
  await set(page, { page: "Notes" });
  await page.clock.runFor(500);
  // There, the mouse is on a card, and on one of the buttons in that.
  expect(await raised(page)).toEqual(["Ada", expect.stringMatching(/^Ada (red|green|blue|pink)$/)]);
  await page.mouse.move(left + 100, 4);
  await page.clock.runFor(500);
  expect(await raised(page)).toEqual([]);
});

test("where the browser draws, nothing comes, and nothing is left behind", async ({ page }) => {
  await open(page);
  const [left, top] = await boxOf(thingOf(page, "Ben"));
  const plain = (is: boolean): Promise<void> =>
    page.evaluate((isIt) => (window as unknown as Hatch).app.plain(isIt), is);
  await goTo(page, left + 90, top + 30);
  expect(await raised(page)).toEqual(["Ben"]);
  await plain(true);
  await page.clock.runFor(500);
  expect(await raised(page)).toEqual([]);
  expect((await boxOf(thingOf(page, "Ben")))[1]).toBe(top);
  // There, its side is a shadow, and nobody can press one.
  const { y = 0, height = 0 } = (await thingOf(page, "Ben").boundingBox()) ?? {};
  await page.mouse.click(left + 90, y + height + 3);
  expect(await pressed(page)).toEqual([]);
  await page.mouse.move(left + 90, top + 30);
  await plain(false);
  await expect
    .poll(async () => {
      await page.clock.runFor(200);
      return raised(page);
    })
    .toEqual(["Ben"]);
});

test("from one look to another, what is up goes down as the sides get thinner, and comes with them", async ({
  page,
}) => {
  await open(page);
  const [left, top] = await boxOf(thingOf(page, "Ben"));
  await goTo(page, left + 90, top + 30);
  /** How far up the row is in each picture on the way to this look. */
  const wear = async (name: "flat" | "solid"): Promise<readonly number[]> => {
    await pictures(page);
    await page.evaluate((skin) => (window as unknown as Hatch).app.wear(skin), name);
    await page.clock.runFor(1000);
    const all = await pictures(page);
    expectAlong(all);
    // More than a few of them, and after the last one nothing runs.
    expect(all.length).toBeGreaterThan(9);
    await page.clock.runFor(500);
    expect(await pictures(page)).toEqual([]);
    return all.map(({ drawn: [row] }) => top - (row?.[1] ?? top));
  };
  const down = await wear("flat");
  expect(await raised(page)).toEqual([]);
  const up = await wear("solid");
  expect(await raised(page)).toEqual(["Ben"]);
  for (const all of [[...down].reverse(), up]) {
    const [first = Number.NaN, last = 0] = [all[0], all.at(-1)];
    expect(first).toBeLessThan(0.5);
    expect(last).toBeGreaterThan(4);
    // It never turns around on its way, and never jumps.
    const steps = all.slice(1).map((one, k) => one - (all[k] ?? 0));
    expect(Math.min(...steps)).toBeGreaterThan(-0.01);
    expect(Math.max(...steps)).toBeLessThan(1);
  }
});

test("when the engine takes over a page, each element is at once where one sees its thing", async ({
  page,
}) => {
  await open(page, { page: "Shop" });
  await page.evaluate(() => (window as unknown as Hatch).app.plain(true));
  await set(page, { page: "Notes" });
  await goTo(page, 412, 460);
  const [now, glides] = await page.evaluate(() => {
    const { app } = window as unknown as Hatch;
    const { prototype } = CSSStyleDeclaration;
    const { setProperty } = prototype;
    // Whoever watches a page asks the browser for a place after a picture. Here somebody does as soon as an element has its own.
    prototype.setProperty = function tell(...all): void {
      Reflect.apply(setProperty, this, all);
      document.body.getBoundingClientRect();
    };
    app.plain(false);
    prototype.setProperty = setProperty;
    return [app.now(), document.getAnimations().length] as const;
  });
  expect(now.raised).toHaveLength(2);
  expectAlong([now]);
  // A browser would go on with it by its own clock, and our pictures know nothing of that.
  expect(glides).toBe(0);
});
