// What one can press is a real thing: it comes toward the mouse and leans, and it gives way. In each picture, its element is
// where the engine has drawn it. So whatever one sees is what one presses.
import { expect, test } from "playwright/test";
import {
  arrive,
  boxOf,
  expectAlong,
  find,
  goTo,
  type Hatch,
  NAMES,
  open,
  paintsDepth,
  pictures,
  pressed,
  raised,
  quiet,
  said,
  see,
  set,
  TAKES,
  thingOf,
  WINDOW,
} from "./solid";
import type { Box } from "./solid-app";

test.use({ viewport: WINDOW });
// In every picture, the page itself also compares where the browser has a box with its own layout. That's at rest.
test.afterEach(async ({ page }) => expect(await said(page)).toEqual([]));

test("a row comes toward the mouse with everything on it, and goes back to where it was", async ({
  page,
}) => {
  await open(page);
  const before = await see(page);
  const [left, top, right, bottom] = await boxOf(thingOf(page, "Ben"));
  await page.mouse.move(right - 100, top + 20);
  await page.clock.runFor(1000);
  const all = await pictures(page);
  // One for each frame, the last of them for the end. After that, nothing runs.
  expect(all.length).toBeLessThanOrEqual(Math.ceil(TAKES / 16) + 1);
  expectAlong(all);
  const last = all.at(-1);
  expect(last?.raised).toEqual(["Ben"]);
  // Itself, its picture and its button. They're all higher now, and wider on the side of the mouse.
  expect(last?.drawn).toHaveLength(3);
  const [x, y, to, end] = await boxOf(thingOf(page, "Ben"));
  expect(y).toBeCloseTo(top - 5, 0);
  expect(end).toBeGreaterThan(bottom - 5.5);
  expect(end).toBeLessThan(bottom - 4);
  expect(to - right).toBeGreaterThan(1);
  expect(Math.abs(x - left)).toBeLessThan(to - right);

  // It leans with each move of the mouse, and each of them is one picture.
  await page.mouse.move(left + 100, top + 20);
  await page.clock.runFor(1000);
  const next = await pictures(page);
  expect(next).toHaveLength(1);
  expectAlong(next);
  expect((await boxOf(thingOf(page, "Ben")))[0]).toBeLessThan(left - 1);

  await goTo(page, 5, 300);
  expectAlong(await pictures(page));
  expect(await raised(page)).toEqual([]);
  expect((await see(page)).equals(before)).toBe(true);
});

test("what one sees is what one presses, all around a row that leans", async ({
  page,
  browserName,
}) => {
  await open(page);
  const [left, top, right, bottom] = await boxOf(thingOf(page, "Ben"));
  for (const [across, down] of [
    [0.1, 0.2],
    [0.7, 0.9],
  ] as const) {
    await goTo(page, left + (right - left) * across, top + (bottom - top) * down);
    const picture = (await see(page)).toString("base64");
    const wrong = await page.evaluate(
      ([png, around]) => (window as unknown as Hatch).app.scan(png, "Ben", around),
      [picture, [left, top, right, bottom]] as const,
    );
    // Beside a round corner that leans, WebKit still hears a press for a few pixels.
    const isRound = browserName === "webkit" && wrong.length < 9;
    expect(isRound ? wrong.filter((one) => one.includes("seen, but")) : wrong).toEqual([]);
  }
});

test("each of its corners hears a press, where it is now, and nothing beside them does", async ({
  page,
}) => {
  await open(page);
  const rest = await boxOf(thingOf(page, "Cleo"));
  for (const [across, down] of [
    [0, 1],
    [2, 1],
    [0, 3],
    [2, 3],
  ] as const) {
    /** So far from the corner to the inside, or from there to the outside. Its corners are round. */
    const at = (box: typeof rest, by: number): [number, number] => [
      (box[across] ?? 0) + (across === 0 ? by : -by),
      (box[down] ?? 0) + (down === 1 ? by : -by),
    ];
    await goTo(page, ...at(rest, 6));
    expect(await raised(page)).toEqual(["Cleo"]);
    const now = await boxOf(thingOf(page, "Cleo"));
    await page.mouse.move(...at(now, 4));
    await page.clock.runFor(100);
    await page.mouse.down();
    await page.clock.runFor(200);
    await page.mouse.up();
    expect(await pressed(page), `${across} ${down}`).toEqual(["Cleo"]);
    await page.clock.runFor(500);
    if (down === 1) {
      // Below it there's its side.
      await page.mouse.click(...at(now, -4));
      expect(await pressed(page)).toEqual([]);
    }
    await goTo(page, 5, 300);
  }
});

test("its side belongs to it, at rest and when it has come", async ({ page }) => {
  await open(page);
  const [left, , , bottom] = await boxOf(thingOf(page, "Ben"));
  // It's six pixels high, and there it's still at rest.
  await page.mouse.move(left + 60, bottom + 5);
  await page.mouse.down();
  await page.mouse.up();
  expect(await pressed(page)).toEqual(["Ben"]);
  await goTo(page, 5, 300);
  await page.mouse.click(left + 60, bottom + 8);
  expect(await pressed(page)).toEqual([]);
  await goTo(page, left + 60, bottom - 10);
  const [, , , now] = await boxOf(thingOf(page, "Ben"));
  await page.mouse.move(left + 60, now + 4);
  await page.clock.runFor(100);
  await page.mouse.down();
  await page.clock.runFor(100);
  await page.mouse.up();
  expect(await pressed(page)).toEqual(["Ben"]);
  // The button on it is a thing of its own.
  const [x, , , end] = await boxOf(thingOf(page, "Dan").getByRole("button"));
  await page.mouse.click(x + 10, end + 3);
  expect(await pressed(page)).toEqual(["Dan done"]);
});

type Way = readonly [fromX: number, fromY: number, toX: number, toY: number];
/** To this height of a row, once from inside of it and once from beyond that end. */
const upright = ([left, top, , bottom]: Box, y: number): readonly Way[] =>
  [top + 30, y > top ? bottom + 16 : top - 14].map((from) => [left + 90, from, left + 90, y]);
/** Where a mouse can rest at the edge of a row, or of a picture that can be pressed as well. */
const RESTS: Readonly<Record<string, (row: Box, picture: Box) => readonly Way[]>> = {
  "at its upper end": (row) => [-5, -4, 0].flatMap((by) => upright(row, row[1] + by)),
  "at its lower end, with the side below it": (row) =>
    [0, 1, 4, 5, 6, 7, 11].flatMap((by) => upright(row, row[3] + by)),
  "to its left and right": ([left, top, right]) =>
    [left, right].flatMap((side) =>
      [-1, 0, 0.5, 1].flatMap((by) =>
        [side - 11, side + 11].map((from): Way => [from, top + 30, side + by, top + 30]),
      ),
    ),
  "at the lower end of a picture": (_, [left, , , end]) =>
    [-4, -1, 0, 3, 4, 7].map((by) => [left + 60, end + 8, left + 30, end + by]),
};
for (const [where, waysOf] of Object.entries(RESTS)) {
  test(`below a mouse that rests, nothing trembles: ${where}`, async ({ page }) => {
    await open(page);
    const row = await boxOf(thingOf(page, "Ben"));
    const picture = await boxOf(page.getByRole("button", { name: "Logo" }));
    const [left, top] = row;
    for (const [fromX, fromY, toX, toY] of waysOf(row, picture)) {
      await goTo(page, fromX, fromY);
      await goTo(page, toX, toY);
      const way = `from ${fromX - left}, ${fromY - top} to ${toX - left}, ${toY - top}`;
      expect(await quiet(page), way).toEqual([]);
    }
  });
}

test("nor does it below a mouse that holds something down at its very edge", async ({ page }) => {
  await open(page);
  const [left, top, right, bottom] = await boxOf(thingOf(page, "Ben"));
  const [x, y] = [left + 90, top + 30];
  for (const [atX, atY] of [
    ...[left - 0.4, left, left + 1, right - 1, right - 0.4, right].map((at) => [at, y] as const),
    ...[-4, 0, 1, 2, 3, 4].map((by) => [x, top + by] as const),
    ...[-1, 1, 3, 5].map((by) => [x, bottom + by] as const),
  ]) {
    await goTo(page, x, y);
    await goTo(page, atX, atY);
    await page.mouse.down();
    expect(await quiet(page), `at ${atX - left}, ${atY - top}`).toEqual([]);
    await page.mouse.up();
  }
});

test("it gives way below a press, comes up again, and has been pressed", async ({ page }) => {
  await open(page);
  const [left, top] = await boxOf(thingOf(page, "Ben"));
  await goTo(page, left + 90, top + 30);
  await page.mouse.down();
  await page.clock.runFor(300);
  expectAlong(await pictures(page));
  // It goes in where the mouse is, so all of it a bit more or less than three pixels.
  const [, y] = await boxOf(thingOf(page, "Ben"));
  expect(y - top).toBeGreaterThan(1.5);
  expect(y - top).toBeLessThan(4.5);
  // It stays in for as long as somebody holds it. WebKit speaks of a mouse without a button meanwhile.
  expect(await quiet(page)).toEqual([]);
  expect((await boxOf(thingOf(page, "Ben")))[1]).toBeCloseTo(y, 1);
  await page.mouse.up();
  await page.clock.runFor(500);
  expect(await pressed(page)).toEqual(["Ben"]);
  expect((await boxOf(thingOf(page, "Ben")))[1]).toBeCloseTo(top - 5, 0);
  // At its upper edge, it goes away below the mouse. One has pressed it all the same.
  await page.mouse.move(left + 90, top - 3);
  await page.clock.runFor(100);
  await page.mouse.down();
  await page.clock.runFor(300);
  await page.mouse.up();
  expect(await pressed(page)).toEqual(["Ben"]);
});

test("what nobody can use lies lower, and comes up by itself as soon as one can", async ({
  page,
}) => {
  await open(page);
  const button = page.getByRole("button", { name: "New", exact: true });
  const [left, top, right, bottom] = await boxOf(button);
  const before = await see(page);
  await set(page, { isShut: true });
  await arrive(page);
  await pictures(page);
  /** How far down it is, at its upper edge and at its lower one. */
  const down = async (): Promise<readonly number[]> => {
    const [, y, , end] = await boxOf(button);
    return [y - top, end - bottom].map(Math.round);
  };
  expect([await raised(page), await down()]).toEqual([["New"], [3, 3]]);
  // It stays there, nothing runs for that, and a mouse changes nothing.
  expect(await quiet(page)).toEqual([]);
  await goTo(page, (left + right) / 2, (top + bottom) / 2);
  await page.mouse.down();
  await page.mouse.up();
  expect([await down(), await pressed(page)]).toEqual([[3, 3], []]);
  // As it comes up, its element goes along. So whoever presses it on the way has pressed it.
  await goTo(page, 5, 300);
  await pictures(page);
  await set(page, { isShut: false });
  await page.clock.runFor(1000);
  const all = await pictures(page);
  expect(all.length).toBeGreaterThan(2);
  expect(all.length).toBeLessThanOrEqual(Math.ceil(TAKES / 16) + 2);
  expectAlong(all);
  expect([await raised(page), await down()]).toEqual([[], [0, 0]]);
  expect((await see(page)).equals(before)).toBe(true);
  // Whoever wants less motion sees one picture for each.
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const isShut of [true, false]) {
    await set(page, { isShut });
    await page.clock.runFor(17);
    expect(await down()).toEqual(isShut ? [3, 3] : [0, 0]);
  }
});

test("whoever wants less motion sees nothing come or lean, but a press goes in, and at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const [left, top, , bottom] = await boxOf(thingOf(page, "Ben"));
  const before = await see(page);
  await goTo(page, left + 90, top + 30);
  await page.mouse.move(left + 200, top + 40);
  await page.clock.runFor(300);
  await pictures(page);
  expect(await raised(page)).toEqual([]);
  expect((await see(page)).equals(before)).toBe(true);
  await page.mouse.down();
  await page.clock.runFor(17);
  // One picture, and it's all the way in. Its colors have nothing to do here, so nothing else comes.
  expectAlong(await pictures(page));
  const [, y, , end] = await boxOf(thingOf(page, "Ben"));
  expect([y - top, end - bottom].map(Math.round)).toEqual([3, 3]);
  await page.mouse.up();
  await page.clock.runFor(17);
  expect(await raised(page)).toEqual([]);
  expect(await pressed(page)).toEqual(["Ben"]);
  // Below its lower end, there's nothing to hold.
  await page.mouse.click(left + 90, bottom + 8);
  expect(await pressed(page)).toEqual([]);

  // Somebody can change their mind while a row is up. The next picture knows about that.
  await goTo(page, 5, 300);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await goTo(page, left + 90, top + 30);
  expect(await raised(page)).toEqual(["Ben"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  let by = 0;
  await expect
    .poll(async () => {
      by += 1;
      await goTo(page, left + 90 + by, top + 30);
      return raised(page);
    })
    .toEqual([]);
});

test("the ring around the focus goes around all of a thing, and along with it", async ({
  page,
  browserName,
}) => {
  await open(page);
  /** Where the ring is, and where the thing is that has the focus. */
  const ring = async (): Promise<readonly [ring: Box, thing: Box]> => [
    await find(page, "green"),
    await boxOf(page.locator(":focus")),
  ];
  // First a picture, and then a button. Outside of a list, it's two pixels thick, and two away.
  for (const name of ["Logo", "New"]) {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name })).toBeFocused();
    const [around, thing] = await ring();
    expect(around, name).toEqual([thing[0] - 4, thing[1] - 4, thing[2] + 4, thing[3] + 4 + 4]);
  }
  await page.keyboard.press("Tab");
  // In a list, it's drawn inside.
  const [inside, row] = await ring();
  expect(inside).toEqual([row[0], row[1], row[2], row[3] + 6]);
  for (const [x, y] of [
    [row[2] - 110, row[1] + 10],
    [row[0] + 40, row[3] - 8],
  ] as const) {
    await pictures(page);
    await goTo(page, x, y);
    expectAlong(await pictures(page), { isSeen: true });
    expect(await raised(page)).toEqual(["Ada"]);
    const [now, thing] = await ring();
    expect(thing[1]).toBeLessThan(row[1] - 4);
    if (!paintsDepth(browserName)) {
      continue;
    }
    // Its edges are soft now.
    const off = [now[0] - thing[0], now[1] - thing[1], now[2] - thing[2], now[3] - thing[3] - 6];
    expect(Math.max(...off.map(Math.abs)), String(off)).toBeLessThan(1.6);
  }
});

test("where the browser draws, that ring goes around the side as well, and a thing goes into it", async ({
  page,
}) => {
  await open(page, {}, true);
  // A picture has its own edge where the others have their ring, so that one goes around its face.
  for (const [name, side] of [
    ["Logo", 0],
    ["New", 4],
  ] as const) {
    await page.keyboard.press("Tab");
    const thing = page.getByRole("button", { name });
    await expect(thing).toBeFocused();
    const [left, top, right, bottom] = await boxOf(thing);
    const ring = [left - 4, top - 4, right + 4, bottom + side + 4];
    expect(await find(page, "green"), name).toEqual(ring);
    await page.mouse.move(left + 20, top + 20);
    await page.mouse.down();
    await expect.poll(async () => (await boxOf(thing))[1] - top).toBe(side > 0 ? 3 : 0);
    expect(await find(page, "green"), `${name}, pressed`).toEqual(ring);
    // It isn't let go on it, or something would happen.
    await page.mouse.move(left - 5, 300);
    await page.mouse.up();
  }
});

test("whoever watches the page hears nothing wrong when the engine takes over from the browser", async ({
  page,
}) => {
  await open(page, { isShut: true });
  // Each picture looks at one box, and then it's the turn of the next. "New" is off, and the browser draws that lower itself.
  await page.evaluate(() => {
    const { app } = window as unknown as Hatch;
    for (let round = 0; round < 40; round++) {
      app.plain(true);
      app.plain(false);
    }
  });
  expect((await pictures(page)).length).toBeGreaterThanOrEqual(40);
  expect(await said(page)).toEqual([]);
});

test("the lines of a field go along by whole pixels, and so do marked words and the cursor", async ({
  page,
  browserName,
}) => {
  await open(page, { page: "Notes" });
  const [left, top, right] = await boxOf(thingOf(page, "Ada"));
  const field = thingOf(page, "Ada").getByRole("textbox");
  // Only what stands in fields is red. Another card would have some, too.
  await set(page, { things: ["Ada"] });
  await page.clock.runFor(500);
  const before = await find(page, "red");
  const rest = await see(page);
  await goTo(page, right - 30, top + 20);
  const all = await pictures(page);
  expectAlong(all);
  // The card, its field and its buttons: all that one sees of those.
  expect(all.at(-1)?.drawn.length).toBeGreaterThan(5);
  const lines = await find(page, "red");
  const by = lines.map((side, k) => side - (before[k] ?? 0));
  // Both lines went equally far, so what they are together is as large as at rest.
  expect(by).toEqual([by[0], by[1], by[0], by[1]]);
  expect(by.every((one) => Number.isInteger(one))).toBe(true);
  expect(by[1]).toBeLessThan(-3);

  // With the focus, the browser writes what stands in a field. That's where the engine had it.
  await field.focus();
  await page.clock.runFor(100);
  const own = await find(page, "red");
  if (paintsDepth(browserName)) {
    const off = own.map((side, k) => Math.abs(side - (lines[k] ?? 0)));
    expect(Math.max(...off), String(off)).toBeLessThan(2.5);
  }
  // Somebody types while all of it leans, and then the mouse is gone. It's as if nothing had leaned.
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await page.keyboard.press("Backspace");
  await field.blur();
  await goTo(page, 2, WINDOW.height - 2);
  expect(await raised(page)).toEqual([]);
  expect((await see(page)).equals(rest)).toBe(true);

  // And words that somebody has marked.
  const name = thingOf(page, "Ada").getByText("Ada", { exact: true });
  await name.evaluate((one) => getSelection()?.selectAllChildren(one));
  // A browser shows that with its next picture.
  await expect.poll(async () => (await find(page, "yellow"))[0]).toBeLessThan(WINDOW.width);
  const marked = await find(page, "yellow");
  const [x, y] = await boxOf(name);
  expect(Math.abs(marked[0] - x) + Math.abs(marked[1] - y)).toBeLessThan(6);
  await goTo(page, left + 40, top + 100);
  const [toX, toY] = await boxOf(name);
  const now = await find(page, "yellow");
  expect(toY).toBeLessThan(y - 3);
  if (paintsDepth(browserName)) {
    expect(Math.abs(now[0] - marked[0] - (toX - x)), "across").toBeLessThan(1.6);
    expect(Math.abs(now[1] - marked[1] - (toY - y)), "down").toBeLessThan(1.6);
  }
});

test("a menu stands at its button as if that were at rest", async ({ page }) => {
  await open(page);
  const done = thingOf(page, "Ben").getByRole("button");
  const [left, , right, bottom] = await boxOf(done);
  await goTo(page, left + 20, bottom - 10);
  expect(await raised(page)).toEqual(["Ben", "Done"]);
  await page.mouse.down();
  await page.mouse.up();
  const menu = page.getByRole("button", { name: "Share" }).locator("..");
  await expect(menu).toBeVisible();
  const [, y, to] = await boxOf(menu);
  expect([y - bottom, to - right].map(Math.round)).toEqual([6, 0]);
  for (const by of [5, 20, 35, 60, 75]) {
    await page.mouse.move(left + by, bottom - 12);
    await page.clock.runFor(100);
    expect(await boxOf(menu)).toEqual([to - 120, y, to, (await boxOf(menu))[3]]);
  }
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true });
  test("nothing leans or comes, and a thing only gives way while somebody presses it", async ({
    page,
  }) => {
    await open(page);
    const [left, top] = await boxOf(thingOf(page, "Ben"));
    const [x, y] = await boxOf(thingOf(page, "Ella"));
    await page.touchscreen.tap(left + 90, top + 30);
    await page.clock.runFor(60);
    // It goes in as a whole. Its first eight numbers would say how it leans.
    const says = await thingOf(page, "Ben").evaluate((one) => (one as HTMLElement).style.transform);
    expect(says).toMatch(/^matrix3d\(1, 0, 0, 0, 0, 1, 0, 0, /);
    expect((await boxOf(thingOf(page, "Ben")))[1]).toBeGreaterThan(top + 1);
    await page.clock.runFor(500);
    expectAlong(await pictures(page));
    expect([await raised(page), await pressed(page)]).toEqual([[], ["Ben"]]);
    // A browser goes on saying that this finger is there. But it isn't, also when something else comes in.
    await set(page, { things: ["Zoe", ...NAMES] });
    await page.clock.runFor(1000);
    expect(await raised(page)).toEqual([]);

    // On a laptop with both, the mouse can still rest somewhere.
    await page.mouse.move(left + 90, top + 30);
    await page.clock.runFor(500);
    expect(await raised(page)).toEqual(["Ada"]);
    await page.touchscreen.tap(x + 90, y + 30);
    await page.clock.runFor(1000);
    expect([await raised(page), await pressed(page)]).toEqual([[], ["Dan"]]);
  });
});
