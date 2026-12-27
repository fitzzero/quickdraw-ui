// What things with a thickness look like, on every screen: at rest, on their way, when they are there, and pressed. The clock
// stands still in each of these pictures.
import { expect, type Page, test } from "playwright/test";
import { png } from "./gallery";
import {
  arrive,
  boxOf,
  differ,
  find,
  follow,
  type Hatch,
  open,
  pictures,
  raised,
  SAME,
  said,
  see,
  set,
  TAKES,
  thingOf,
  WINDOW,
} from "./solid";
import type { Box } from "./solid-app";

test.use({ viewport: WINDOW });
test.afterEach(async ({ page }) => expect(await said(page)).toEqual([]));

const wear = async (page: Page, skin: "solid" | "flat"): Promise<void> => {
  await page.evaluate((name) => (window as unknown as Hatch).app.wear(name), skin);
  await arrive(page);
};
const goTo = async (page: Page, x: number, y: number): Promise<void> => {
  await page.mouse.move(x, y);
  await arrive(page);
};
/** The same box, and so much more around it. */
const more = ([left, top, right, bottom]: Box, by: number, below = by): Box =>
  [...[left - by, top - by, right + by, bottom + below]] as unknown as Box;
/**
 * Where a side can be: below everything that can be pressed, and beside its round corners. None is thicker than this. All of
 * it as the browser has it.
 */
const sidesIn = (page: Page): Promise<readonly Box[]> =>
  page.locator("#app [data-press],#app button").evaluateAll((all) =>
    all.map((one) => {
      const { left, right, bottom } = one.getBoundingClientRect();
      return [left, bottom - 10, right, bottom + 6] as const;
    }),
  );
/** Red and green, and below them yellow and blue. */
const FOUR = `data:image/png;base64,${png(80, 80, (x, y) => {
  const [isRight, isBelow] = [x >= 40, y >= 40];
  const color = isBelow
    ? isRight
      ? [40, 60, 230]
      : [240, 220, 20]
    : isRight
      ? [20, 200, 40]
      : [230, 30, 30];
  return [...color, 255] as unknown as readonly [number, number, number, number];
}).toString("base64")}`;

test("at rest, their sides are all that is new", async ({ page }) => {
  await open(page);
  const solid = await see(page);
  await wear(page, "flat");
  const flat = await see(page);
  expect(await differ(page, flat, solid, await sidesIn(page))).toEqual(SAME);
  // There is one, as wide as the row, but for its round corners.
  const [left, , right, bottom] = await boxOf(thingOf(page, "Ben"));
  const below = await differ(page, flat, solid, [
    [0, 0, WINDOW.width, bottom],
    [0, bottom + 6, WINDOW.width, WINDOW.height],
  ]);
  const by = await page.evaluate(() => devicePixelRatio);
  expect(below.pixels).toBeGreaterThan((right - left - 12) * 6 * by * by);
  await wear(page, "solid");
  expect(await differ(page, solid, await see(page))).toEqual(SAME);
});

test("halfway, there and pressed, it's where the engine says, and all else stays as it is", async ({
  page,
}) => {
  await open(page);
  const [left, top, right, bottom] = await boxOf(thingOf(page, "Ben"));
  const rest = await see(page);
  const say = thingOf(page, "Ben").getByText("Ben", { exact: true });
  const words = await boxOf(say);
  // As wide as the name, and not as all the room that it has.
  const name: Box = [words[0], words[1], words[0] + 40, words[3]];
  const heights: number[] = [];
  const look = async (): Promise<void> => {
    const now = await see(page);
    const [drawn] = (await pictures(page)).at(-1)?.drawn ?? [];
    const [x = 0, y = 0, to = 0, end = 0] = drawn ?? [];
    heights.push(y - top);
    // It and its side, wherever it is, and where it was. Its foot stays on the page.
    const around = [
      [left, top, right, bottom + 6],
      [x - 0.5, y - 0.5, to + 0.5, Math.max(end + 6.5, bottom + 6)],
    ] as unknown as readonly Box[];
    expect(await differ(page, rest, now, around)).toEqual(SAME);
    // Its words have gone by whole pixels of the screen, and are as sharp as at rest.
    expect(await follow(page, rest, now, name, y - top)).toBeGreaterThan(0.995);
  };
  await page.mouse.move(right - 110, top + 15);
  await page.clock.runFor(TAKES / 2);
  expect(await raised(page)).toEqual(["Ben"]);
  await look();
  await goTo(page, right - 111, top + 15);
  await look();
  await page.mouse.down();
  await arrive(page);
  await look();
  await page.mouse.up();
  await goTo(page, 5, 300);
  expect(await differ(page, rest, await see(page))).toEqual(SAME);
  // On the way, up, and in the page.
  const [half = 0, up = 0, down = 0] = heights;
  expect(half).toBeLessThan(-1);
  expect(up).toBeLessThan(half);
  expect(up).toBeCloseTo(-5, 0);
  expect(down).toBeGreaterThan(1);
});

test("a photo leans with its row, and one that covers a whole thing leaves its side", async ({
  page,
}) => {
  await open(page, { photo: FOUR, things: ["Ben"] });
  await arrive(page);
  await expect.poll(async () => (await find(page, "red"))[0]).toBeLessThan(WINDOW.width);
  /** Where the three colors are that a test finds, and where they belong in this box. */
  const expectFour = async (box: Box, by: number): Promise<void> => {
    const [left, top, right, bottom] = box;
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    for (const [ink, there] of [
      ["red", [left, top, x, y]],
      ["green", [x, top, right, y]],
      ["yellow", [left, y, x, bottom]],
    ] as const) {
      const found = await find(page, ink);
      const off = found.map((side, k) => Math.abs(side - (there[k] ?? 0)));
      expect(Math.max(...off), `${ink}: ${found}, and not ${there}`).toBeLessThanOrEqual(by);
    }
  };
  const [logo, face] = [
    page.getByRole("button", { name: "Logo" }),
    thingOf(page, "Ben").locator("[class^=b]").first(),
  ];
  const [logoAt, faceAt] = [await boxOf(logo), await boxOf(face)];
  const both = await see(page);
  // One after the other, or a color would be there twice.
  await set(page, { things: [] });
  await arrive(page);
  const rest = await see(page);
  await expectFour(logoAt, 0);
  // Below it is its side.
  const [x, , to, end] = logoAt;
  await wear(page, "flat");
  const flat = await see(page);
  await wear(page, "solid");
  expect(await differ(page, flat, rest, await sidesIn(page))).toEqual(SAME);
  const beside: readonly Box[] = [
    [0, 0, WINDOW.width, end],
    [to, 0, WINDOW.width, WINDOW.height],
  ];
  expect((await differ(page, flat, rest, beside)).pixels).toBeGreaterThan((to - x - 16) * 4);
  await goTo(page, to - 4, end - 4);
  expect((await boxOf(logo))[1]).toBeLessThan(logoAt[1] - 3);
  await expectFour(await boxOf(logo), 1);
  await goTo(page, 5, 300);
  expect(await differ(page, rest, await see(page))).toEqual(SAME);

  await set(page, { things: ["Ben"], photo: null });
  await arrive(page);
  await set(page, { photo: FOUR });
  await arrive(page);
  await expect.poll(async () => (await differ(page, both, await see(page))).pixels).toBe(0);
  await goTo(page, faceAt[0] + 2, faceAt[1] + 4);
  expect(await raised(page)).toEqual(["Ben"]);
  const now = await see(page);
  // The one above is at rest, so only this one is somewhere else.
  const [left, top, right, bottom] = await boxOf(face);
  expect(top).toBeLessThan(faceAt[1] - 3);
  const isOther = await differ(page, both, now, [more([left, top, right, bottom], 1)]);
  expect(isOther.pixels).toBeGreaterThan(0);
});

test("a list cuts off what leans in it, flat and where it always does", async ({ page }) => {
  await open(page);
  const view = page.locator(".v").first();
  const list = await boxOf(view);
  const [left] = await boxOf(thingOf(page, "Ben"));
  // Its first row is halfway out of sight at the upper end. A browser says that with its next frame.
  await view.evaluate((one) => {
    one.scrollTop = 40;
  });
  await see(page);
  await page.clock.runFor(100);
  const rest = await see(page);
  await goTo(page, left + 30, list[1] + 8);
  expect(await raised(page)).toEqual(["Ada"]);
  expect(await differ(page, rest, await see(page), [list])).toEqual(SAME);
  // It has come nearer, and its upper end is still out of sight.
  expect((await differ(page, rest, await see(page))).pixels).toBeGreaterThan(100);
  await goTo(page, 5, 300);
  expect(await differ(page, rest, await see(page))).toEqual(SAME);
});
