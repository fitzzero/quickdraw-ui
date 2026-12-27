// What one can press is a real thing: it comes toward the mouse and leans, and it gives way. In each picture, its element is
// where the engine has drawn it. So whatever one sees is what one presses.
import { expect, test } from "playwright/test";
import {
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

test("below a mouse that rests, nothing trembles, wherever that is", async ({ page }) => {
  await open(page);
  const [left, top, right, bottom] = await boxOf(thingOf(page, "Ben"));
  const [x, y] = [left + 90, top + 30];
  /** Into the row, and out of it: at its upper end, at its lower one with the side below it, and to the left and right. */
  const ends = [-5, -4, 0, ...[0, 1, 4, 5, 6, 7, 11].map((by) => bottom - top + by)];
  const sides = [left, right].flatMap((side) => [-1, 0, 0.5, 1].map((by) => [side, by] as const));
  const ways = [
    ...ends.flatMap((by) => {
      const outside = by > 0 ? bottom + 16 : top - 14;
      return [outside, y].map((from) => [x, from, x, top + by] as const);
    }),
    ...sides.flatMap(([side, by]) =>
      [side - 11, side + 11].map((from) => [from, y, side + by, y] as const),
    ),
  ];
  // A picture that can be pressed as well, at its lower end.
  const [x0, , , end] = await boxOf(page.getByRole("button", { name: "Logo" }));
  const picture = [-4, -1, 0, 3, 4, 7].map((by) => [x0 + 60, end + 8, x0 + 30, end + by] as const);
  for (const [fromX, fromY, toX, toY] of [...ways, ...picture]) {
    await goTo(page, fromX, fromY);
    await goTo(page, toX, toY);
    await pictures(page);
    await page.clock.runFor(600);
    const way = `from ${fromX - left}, ${fromY - top} to ${toX - left}, ${toY - top}`;
    expect(await pictures(page), way).toEqual([]);
  }
});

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
    await page.clock.runFor(600);
    // A browser can take a while to say that the mouse is on something else now.
    await see(page);
    await page.clock.runFor(600);
    await pictures(page);
    await see(page);
    await page.clock.runFor(600);
    expect(await pictures(page), `at ${atX - left}, ${atY - top}`).toEqual([]);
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

// --- nothing gets stuck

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
  // Without a side, there's nothing to press below it either.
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
