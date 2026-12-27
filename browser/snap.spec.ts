// Whatever somebody pulls clicks into the place that they mean: with a mouse, with a finger, and for whoever watches.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";
import { colorsAt } from "./pictures";

type Point = readonly [x: number, y: number];
const DESK = { width: 1280, height: 800 };
/** On a phone, three pages in a row are so small that a finger takes none of them, and pushes the board. */
const TABLET = { width: 820, height: 1000 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const PAGES = `Home: screen, 200 x 300
  Head: 40 high
  Row: row
    Save: button "Save", 90 wide
    Cancel: button "Cancel", 60 wide

Cart: screen, 200 x 300

Pay: screen, 200 x 300
`;
const PLACES = { Home: [0, 0], Cart: [260, 90], Pay: [490, 420] } as const;
/** All three pages in sight. Says how many pixels of the window one of the board is. */
async function allOf(board: Board): Promise<number> {
  await board.look("all");
  return (await board.where("Home")).wide / 200;
}
/** Takes a page by its name, and brings it to this place of the board, or so far beside it in the window. */
async function carry(board: Board, name: string, to: Point, [byX, byY]: Point): Promise<Point> {
  const [home, own] = [await board.where("Home"), await board.where(name)];
  const zoom = home.wide / 200;
  const from: Point = [own.x + 12, own.y - 9];
  const at: Point = [home.x + to[0] * zoom + 12 + byX, home.y + to[1] * zoom - 9 + byY];
  await board.down(from);
  await board.move(from, at, 6);
  await board.rest();
  return at;
}
/** Whether there is a line in this color right around here. */
async function isLined(page: Page, [x, y]: Point, color?: string): Promise<boolean> {
  const clip = { x: Math.round(x), y: Math.round(y) - 3, width: 1, height: 7 };
  const places = Array.from({ length: 7 }, (_, k) => [0, k] as const);
  const all = await colorsAt(page, await page.screenshot({ clip }), places);
  // Without a line, there is only the board. At most a dot of it is a bit darker.
  const light = (one: string): number => Number.parseInt(one.slice(1, 3), 16);
  return color === undefined ? all.some((one) => light(one) < 60) : all.includes(color);
}

for (const hand of ["mouse", "finger"] as const) {
  test(`pages that somebody brings roughly into a row stand exactly in it: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    await page.setViewportSize(isFinger ? TABLET : DESK);
    const board = await Board.with(page, PAGES, PLACES, isFinger);
    await allOf(board);
    // So far off is each of them, in pixels of the window.
    const off = isFinger ? 12 : 6;
    await carry(board, "Cart", [240, 0], [off, off]);
    await board.up();
    await carry(board, "Pay", [480, 0], [-off, -off]);
    await board.up();
    const { places } = await board.kept();
    const { Home: home = [], Cart: cart = [], Pay: pay = [] } = places;
    expect([home[1], cart[1], pay[1]]).toEqual([0, 0, 0]);
    // As far from the second one as that is from the first.
    expect((pay[0] ?? 0) - (cart[0] ?? 0)).toBe(cart[0]);
    expect(board.errors).toEqual([]);
  });
}

test("a page that somebody puts down beside another one is as high up, also when that was 15 pixels lower", async ({
  page,
}) => {
  const board = await Board.with(page, "Home: screen, 300 x 500\n", { Home: [0, 0] });
  const { x, y, wide } = await board.where("Home");
  await board.draw("Page", [x + wide + 90, y + 15], [x + wide + 260, y + 380]);
  expect((await board.kept()).places["Page"]?.[1]).toBe(0);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Home");
  // For a click, one sees that before anybody has pressed.
  await board.choose("Page");
  const now = await board.where("Home");
  const at: Point = [now.x + now.wide * 1.5 + 60, now.y + now.high / 2 + 15];
  await page.mouse.move(...at);
  await board.rest();
  expect(await isLined(page, [now.x + now.wide + 14, now.y])).toBe(true);
  await board.press(at);
  expect((await board.kept()).places["Page"]?.[1]).toBe(0);
  expect(board.errors).toEqual([]);
});

test("a thin line says why, and Alt lets go of all of it while the hand holds still", async ({
  page,
}) => {
  const board = await Board.with(page, PAGES, PLACES);
  await allOf(board);
  await expect(board.part("tip")).toHaveText("Shift takes several");
  const { x, y, wide } = await board.where("Home");
  const between: Point = [x + wide + 14, y];
  expect(await isLined(page, between)).toBe(false);
  await carry(board, "Cart", [240, 0], [0, 5]);
  await expect(board.part("tip")).toHaveText("Alt nothing snaps");
  expect(await isLined(page, between)).toBe(true);
  expect((await board.where("Cart")).y).toBeCloseTo(y, 1);
  await page.keyboard.down("Alt");
  await board.rest();
  expect(await isLined(page, between)).toBe(false);
  expect((await board.where("Cart")).y).toBeCloseTo(y + 5, 0);
  await page.keyboard.up("Alt");
  await board.rest();
  expect(await isLined(page, between)).toBe(true);
  // Whoever holds it while they let go gets the place where the hand is. And the key isn't for the browser's menu then.
  const forMenu = await page.evaluateHandle(() => {
    const all: boolean[] = [];
    window.addEventListener("keyup", ({ defaultPrevented }) => all.push(!defaultPrevented));
    return all;
  });
  await page.keyboard.down("Alt");
  await board.rest();
  await board.up();
  await page.keyboard.up("Alt");
  await page.keyboard.press("Alt");
  expect(await forMenu.jsonValue()).toEqual([false, true]);
  const [, top = 0] = (await board.kept()).places["Cart"] ?? [];
  expect(top * (wide / 200)).toBeCloseTo(5, 0);
  await expect(board.part("tip")).toBeHidden();
  expect(await isLined(page, between)).toBe(false);
  expect(board.errors).toEqual([]);
});

test("a box gets as wide as the one beside it when somebody pulls its edge about that far", async ({
  page,
}) => {
  const board = await Board.with(page, PAGES, PLACES);
  await board.look("Home");
  const [save, cancel] = [await board.where("Home.Row.Save"), await board.where("Home.Row.Cancel")];
  const middle = save.y + save.high / 2;
  await board.press([save.x + 12, middle]);
  await board.down([save.x + save.wide, middle]);
  const to: Point = [save.x + cancel.wide + 5, middle + 3];
  await board.move([save.x + save.wide, middle], to);
  await board.rest();
  // Both have a line below them, and those are as long.
  expect((await board.where("Home.Row.Save")).wide).toBeCloseTo(cancel.wide, 1);
  await board.up();
  expect((await board.kept()).text).toContain('"Save": button, 60 wide');
  // Up to the end of its room, it takes what there is, and no number.
  const now = await board.where("Home.Row.Save");
  const { x, wide } = await board.where("Home.Head");
  await board.pull([now.x + now.wide, middle], [x + wide - cancel.wide - 14, middle]);
  expect((await board.kept()).text).toContain('"Save": button, rest');
  expect(board.errors).toEqual([]);
});

test("a phone ticks when a page clicks into something new, and only then", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(TABLET);
  await page.addInitScript(() => {
    const ticks: unknown[] = [];
    Object.assign(window, { ticks });
    Object.defineProperty(navigator, "vibrate", { value: (long: unknown) => ticks.push(long) });
  });
  const ticks = (): Promise<unknown> =>
    page.evaluate(() => (window as unknown as { ticks: unknown }).ticks);
  const board = await Board.with(page, PAGES, PLACES, true);
  await allOf(board);
  const at = await carry(board, "Cart", [240, 0], [0, 40]);
  expect(await ticks()).toEqual([]);
  // Up to where the first page begins, and there it holds on while the finger trembles.
  await board.move(at, [at[0], at[1] - 34], 6);
  await board.move([at[0], at[1] - 34], [at[0] + 1, at[1] - 38], 4);
  await board.rest();
  expect(await ticks()).toEqual([5]);
  await board.up();
  expect((await board.kept()).places["Cart"]?.[1]).toBe(0);
  expect(await ticks()).toEqual([5]);
});

test.describe("with all of its motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });
  test("a box that somebody carries has its gap open in the same picture, and nothing swims after it", async ({
    page,
  }) => {
    const names = ["Ada", "Ben", "Cleo", "Dan"];
    const rows = names.map((name) => `  "${name}": 80 high`).join("\n");
    await page.clock.install({ time: new Date("2026-01-01T10:00:00") });
    const text = `Home: screen, 390 x 844\n${rows}\n\nCart: screen, 390 x 844\n  Total: 80 high\n`;
    const board = await Board.with(page, text, { Home: [0, 0], Cart: [480, 0] });
    await page.clock.pauseAt(new Date("2026-01-01T11:00:00"));
    board.pass = (milliseconds) => page.clock.runFor(milliseconds);
    await board.look("all");
    await board.pass(2000);
    const all = async (): Promise<readonly number[]> => {
      const rects = names.map((name) => `Home.${name}`).concat("Cart.Total");
      const tops = await page.evaluate(
        (paths) =>
          paths.map(
            (path) =>
              (
                window as unknown as { board: { where: (at: string) => { y: number } | undefined } }
              ).board.where(path)?.y ?? Number.NaN,
          ),
        rects,
      );
      return tops.map((top) => Math.round(top * 10) / 10);
    };
    const [ada, cleo] = [await board.spot("Home.Ada"), await board.where("Home.Cleo")];
    const total = await board.where("Cart.Total");
    const before = await all();
    await board.down(ada);
    await board.move(ada, [ada[0] + 3, ada[1] + 8], 2);
    await page.clock.runFor(200);
    expect(await all()).toEqual(before);
    /** What one sees one picture after the hand has got there, and once everything has come to rest. */
    const go = async (to: Point): Promise<readonly (readonly number[])[]> => {
      await page.mouse.move(...to);
      await page.clock.runFor(17);
      const first = await all();
      await page.clock.runFor(85);
      const soon = await all();
      await page.clock.runFor(2000);
      return [first, soon, await all()];
    };
    // Below Cleo: both of those that were in between have made room.
    const [first, , last] = await go([ada[0], cleo.y + cleo.high]);
    expect(first).toEqual(last);
    expect(first).not.toEqual(before);
    // On the other page, the gap is open at once as well. The one that it has left closes a moment later.
    const [there, soon, rest] = await go([total.x + 40, total.y + total.high + 20]);
    expect(there?.[4]).toBe(rest?.[4]);
    expect(there).not.toEqual(rest);
    expect(soon).toEqual(rest);
    expect(board.errors).toEqual([]);
  });
});

test("whoever watches sees the same lines, in that person's color", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada, ben] = await Board.together(page, PAGES);
  for (const board of [ada, ben]) {
    await board.look("all");
  }
  const { x, y, wide } = await ben.where("Home");
  const between: Point = [x + wide + 14, y];
  const color = await ben
    .part("pointer")
    .evaluate((element) => getComputedStyle(element).getPropertyValue("--own"));
  const own = await carry(ada, "Cart", [240, 0], [0, 40]);
  expect(await isLined(page, between)).toBe(false);
  await ada.move(own, [own[0], own[1] - 36]);
  await ada.rest();
  await expect
    .poll(async () => (await isLined(page, between)) || (await isLined(page, between, color)))
    .toBe(true);
  await ada.up();
  await expect.poll(() => isLined(page, between)).toBe(false);
});
