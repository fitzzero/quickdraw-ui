// A chart in a real page: the plane is right below the mouse, one gets into a lane with a hand, with keys and with fingers, and
// when nobody does anything, nothing runs.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, State } from "./charts-app";
import { type Counted, countIn, rests } from "./counts";
import { colorsAt, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { drawn } from "./talk";
import { focus, nothingFor, PATIENT, stops } from "./waits";

type Shown = Window & { app: App };
const SIZE = { width: 900, height: 520 };
test.use({ viewport: SIZE });

async function open(page: Page, state: Partial<State> = {}, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await countIn(page);
  await runApp(page, "charts-app.ts", [SIZE.width, SIZE.height], isPlain);
  await set(page, state);
  // Whoever draws the page, it's only there with the next frame. Before that, one would scroll a page that isn't long yet, and
  // it would stay at its beginning for good.
  await (isPlain ? drawn(page) : rests(page));
}
const set = (page: Page, state: Partial<State>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Shown).app.set(() => next), state);
const now = (page: Page): Promise<State> =>
  page.evaluate(() => (window as unknown as Shown).app.now());
/** Waits until somebody is there. A page shows what a key has done with its next picture. */
const expectAt = (page: Page, wanted: Partial<State>): Promise<void> =>
  expect.poll(() => now(page), PATIENT).toMatchObject(wanted);
const pressed = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.pressed.splice(0));
const chart = (page: Page): Locator => page.getByRole("group", { name: "Power of a day" });
const name = (page: Page, says: string): Locator =>
  page.getByRole("button", { name: says, exact: true });
const FRONT: Partial<State> = { view: { isFront: true } };

/** The mouse goes there, and the picture has all that comes from that. */
async function point(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.move(x, y);
  await rests(page);
}
/**
 * How far beside this place the plane has its bright edge. In the bones that's nearly black, and it's the only thing there that
 * goes straight up. When it's still on its way, there's none.
 */
async function besideAt(page: Page, x: number, y: number): Promise<number | undefined> {
  const [reach, rows] = [Array.from({ length: 43 }, (_, k) => k - 21), [-8, 0, 8]];
  const places = rows.flatMap((down) => reach.map((by) => [x + by, y + down] as const));
  const colors = await colorsAt(page, await photoOf(page), places);
  const light = colors.map((color) => Number.parseInt(color.slice(1, 3), 16));
  /** How light it is there in a row, or right beside that. */
  const near = (row: number, k: number): number =>
    Math.min(...[k - 1, k, k + 1].map((at) => light[row * reach.length + at] ?? 255));
  const all = reach.slice(1, -1).map((by, k) => {
    const most = Math.max(...rows.map((_, row) => near(row, k + 1)));
    return [most, Math.abs(by)] as const;
  });
  const [[most, beside] = [255, 99]] = [...all].sort(([a, b], [c, d]) => a - c || b - d);
  return most < 130 ? beside : undefined;
}

test("the plane stands right below the mouse, while the chart leans and after that", async ({
  page,
}) => {
  await open(page);
  const seen: number[] = [];
  for (const [x, y] of [
    [300, 250],
    [520, 230],
    [180, 270],
    [640, 240],
  ] as const) {
    await page.mouse.move(x, y);
    // It has only just begun to lean.
    for (let photo = 0; photo < 2; photo++) {
      seen.push((await besideAt(page, x, y)) ?? 0);
    }
    await rests(page);
    expect((await besideAt(page, x, y)) ?? 99, `at rest at ${x}`).toBeLessThanOrEqual(2);
  }
  expect(Math.max(...seen)).toBeLessThanOrEqual(2);
  // Code knows which moment that is, in the steps in which somebody has measured.
  const { at = 1 } = (await now(page)).view;
  expect(at % 300).toBe(0);
  expect(at).toBeGreaterThan(0);
});

test("one goes into a lane with two presses, also on its name, and out with Escape", async ({
  page,
}) => {
  await open(page);
  await name(page, "Boats").click();
  await expect(name(page, "Boats")).toHaveAttribute("aria-pressed", "true");
  await rests(page);
  await name(page, "Boats").click();
  await expectAt(page, { path: ["Boats"] });
  await rests(page);
  await expect(name(page, "Boats 2")).toBeVisible();
  expect(await pressed(page)).toEqual(["open Boats"]);
  await chart(page).focus();
  await page.keyboard.press("Escape");
  await expectAt(page, { path: [] });
  await rests(page);
  await page.keyboard.press("Escape");
  // Now it can't go any further out. So the page gets the key, and only this one.
  expect(await pressed(page)).toEqual(["back", "Escape"]);
});

test("a lane is where one sees it, for a press right on it", async ({ page }) => {
  await open(page, FRONT);
  const box = (await chart(page).boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  /** Goes up through all of them at one moment. */
  const seen: string[] = [];
  for (let y = box.y + box.height - 40; y > box.y + 60; y -= 24) {
    await page.mouse.click(box.x + 330, y);
    await drawn(page);
    seen.push(String((await now(page)).view.chosen ?? ""));
    await set(page, FRONT);
    await drawn(page);
  }
  const order = seen.filter((one, k) => one !== seen[k - 1]);
  expect(order).toEqual(["Cranes", "Boats", "Shops", "Rest", ""]);
});

test("the keys do all that a mouse can", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Last" }).focus();
  await page.keyboard.press("Tab");
  await expect(chart(page)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  const at = 86_400 - 300 - 3600;
  await expectAt(page, { view: { at } });
  await page.keyboard.press("ArrowUp");
  await expectAt(page, { view: { at, chosen: "Cranes" } });
  await page.keyboard.press("+");
  await expect.poll(async () => (await now(page)).view.window, PATIENT).toBeDefined();
  const [from = 0, to = 0] = (await now(page)).view.window ?? [];
  expect(to - from).toBeCloseTo(86_400 * 0.8, 0);
  await page.keyboard.press("f");
  await expect.poll(async () => (await now(page)).view.isFront, PATIENT).toBe(true);
  await page.keyboard.press("Enter");
  await expectAt(page, { path: ["Cranes"] });
  // The page has only heard those that no chart knows.
  expect(await pressed(page)).toEqual(["Tab", "Shift", "open Cranes"]);
  // Its names are there as soon as one sees what they belong to.
  await rests(page);
  await page.keyboard.press("Tab");
  await expect(name(page, "Cranes 0")).toBeFocused();
});

test("the wheel looks closer, but in a page that scrolls it only does with the focus", async ({
  page,
}) => {
  await open(page);
  await page.mouse.move(400, 250);
  await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await now(page)).view.window).toBeDefined();
  await open(page, { isLong: true, view: {} });
  const top = (): Promise<number> =>
    page.evaluate(() =>
      Math.max(...[...document.querySelectorAll("*")].map((one) => one.scrollTop)),
    );
  await page.mouse.move(400, 250);
  await page.mouse.wheel(0, 60);
  await expect.poll(top).toBeGreaterThan(20);
  // Some browsers glide there.
  await stops(page.locator(".v"));
  expect((await now(page)).view.window).toBeUndefined();
  // After a plain focus, Safari still moves the page a moment later, and that would look like the wheel.
  await focus(chart(page));
  const before = await top();
  await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await now(page)).view.window).toBeDefined();
  await stops(page.locator(".v"));
  expect(await top()).toBe(before);
});

test("the names of a chart that is scrolled out of sight are still there for the keys", async ({
  page,
}) => {
  for (const isPlain of [false, true]) {
    await open(page, { isLong: true }, isPlain);
    const view = page.locator(".v");
    await view.evaluate((one) => {
      one.scrollTop = one.scrollHeight;
    });
    await drawn(page);
    const isInSight = (): Promise<boolean> =>
      name(page, "Boats").evaluate((one) => {
        const { top, bottom } = one.getBoundingClientRect();
        return top >= 0 && bottom <= innerHeight;
      });
    expect(await isInSight()).toBe(false);
    // A screen reader knows them, and Tab gets there. Then somebody sees where they are.
    await expect(page.getByRole("button")).toHaveCount(2 + 4);
    await name(page, "Cranes").focus();
    await page.keyboard.press("Tab");
    await expect(name(page, "Boats")).toBeFocused();
    await expect.poll(isInSight).toBe(true);
    await stops(view);
    // And whoever reads on below still is at that name.
    await view.evaluate((one) => {
      one.scrollTop = one.scrollHeight;
    });
    await drawn(page);
    expect(await isInSight()).toBe(false);
    await expect(name(page, "Boats")).toBeFocused();
  }
});

test("one finger reads and two look closer, and a page still scrolls below them", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test have fingers");
  await open(page, FRONT);
  const hand = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...at: [number, number][]) =>
    hand.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at.map(([x, y], id) => ({ x, y, id })),
    });
  await touch("touchStart", [300, 250]);
  await touch("touchMove", [340, 252]);
  const readAt = async (): Promise<number> => (await now(page)).view.at ?? 0;
  await expect.poll(readAt, PATIENT).toBeGreaterThan(0);
  const at = await readAt();
  await touch("touchMove", [380, 252]);
  await expect.poll(readAt, PATIENT).toBeGreaterThan(at);
  await touch("touchEnd");
  expect((await now(page)).view.window).toBeUndefined();
  await touch("touchStart", [300, 250], [400, 250]);
  await touch("touchMove", [250, 250], [450, 250]);
  await touch("touchEnd");
  await expect.poll(async () => (await now(page)).view.window, PATIENT).toBeDefined();
  const [from = 0, to = 0] = (await now(page)).view.window ?? [];
  expect((to - from) / 86_400).toBeCloseTo(0.5, 1);
  // Nothing was pressed by that.
  expect((await now(page)).view.chosen).toBeUndefined();
  await touch("touchStart", [300, 400]);
  await touch("touchEnd");
  await expect.poll(async () => (await now(page)).view.chosen, PATIENT).toBeDefined();
});

/** Everything that a hand can do in the middle of the chart, and all keys that it knows. */
async function tryAll(
  page: Page,
  { x, y }: { readonly x: number; readonly y: number },
): Promise<void> {
  await page.mouse.move(x - 40, y);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await page.mouse.click(x, y);
  await page.mouse.wheel(0, -300);
  await page.mouse.down();
  await page.mouse.move(x + 90, y, { steps: 3 });
  await page.mouse.up();
  for (const key of ["ArrowLeft", "ArrowUp", "Enter", "f", "+", "Escape"]) {
    await page.keyboard.press(key);
  }
}
for (const isPlain of [false, true]) {
  const where = isPlain ? "without a graphics card" : "with the engine";
  test(`a chart that code has taken away hears nothing, and Tab goes by, ${where}`, async ({
    page,
  }) => {
    await open(page, {}, isPlain);
    const { x, y, width, height } = (await chart(page).boundingBox()) ?? {
      ...{ x: 0, y: 0, width: 0, height: 0 },
    };
    const middle = { x: x + width / 2, y: y + height / 2 };
    // Somebody is at it when it goes.
    await chart(page).focus();
    await set(page, { hasChart: false, hasWords: false });
    await expect(chart(page)).toHaveCount(0);
    await tryAll(page, middle);
    await page.getByRole("button", { name: "First" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Last" })).toBeFocused();
    await page.keyboard.press("Tab");
    // From there, some browsers go out of the page, and others begin anew.
    const focused = page.locator("#app :focus");
    if ((await focused.count()) > 0) {
      await expect(focused).toHaveText("First");
    }
    expect(await now(page)).toMatchObject({ view: {}, path: [] });
    expect((await pressed(page)).filter((one) => one.startsWith("open"))).toEqual([]);
    // And once there is one again, that hears all of it.
    await set(page, { hasChart: true, hasWords: true });
    await expect(chart(page)).toHaveCount(1);
    await page.mouse.click(middle.x, middle.y);
    await expect.poll(async () => (await now(page)).view.at, PATIENT).toBeDefined();
  });

  test(`when a page is over, nobody hears what a hand does with its chart, ${where}`, async ({
    page,
  }) => {
    await open(page, {}, isPlain);
    const { x, y, width, height } = (await chart(page).boundingBox()) ?? {
      ...{ x: 0, y: 0, width: 0, height: 0 },
    };
    await chart(page).focus();
    await page.evaluate(() => (window as unknown as Shown).app.playing.close());
    await tryAll(page, { x: x + width / 2, y: y + height / 2 });
    await name(page, "Boats").click();
    expect(await now(page)).toMatchObject({ view: {}, path: [] });
    expect((await pressed(page)).filter((one) => /open|back/.test(one))).toEqual([]);
  });
}

test("nothing runs while nothing changes, also with a hand that rests on it", async ({ page }) => {
  await open(page);
  const frames = (): Promise<number> =>
    page.evaluate(() => (window as unknown as Counted).counts.frames);
  for (const does of [
    () => Promise.resolve(),
    () => page.mouse.move(400, 200),
    () => chart(page).focus(),
    () => page.keyboard.press("ArrowUp"),
    () => page.mouse.move(5, 5),
  ]) {
    await does();
    await rests(page);
    const before = await frames();
    await nothingFor(page, 400);
    expect(await frames()).toBe(before);
  }
});

test("a name stays below the mouse that has come to it", async ({ page }) => {
  await open(page);
  // From the other end of the chart, so that it leans as far as it can.
  await point(page, 40, 60);
  for (const says of ["Rest", "Cranes", "Shops"]) {
    // A hand looks where the name goes, and follows it.
    for (let step = 0; step < 3; step++) {
      const { x = 0, y = 0, width = 0, height = 0 } = (await name(page, says).boundingBox()) ?? {};
      await point(page, x + width / 2, y + height / 2);
    }
    expect(await name(page, says).evaluate((one) => one.matches(":hover"))).toBe(true);
  }
});

test("whoever wants less motion gets it from the front, and everything at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const places = (): Promise<readonly number[]> =>
    page
      .getByRole("button")
      .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().left)));
  // All names have the same line to their left, or that and a thin line.
  const [, , ...flat] = await places();
  expect(Math.max(...flat) - Math.min(...flat)).toBeLessThanOrEqual(9);
  await chart(page).focus();
  await page.keyboard.press("f");
  await page.evaluate(
    () =>
      new Promise((then) => {
        requestAnimationFrame(() => requestAnimationFrame(then));
      }),
  );
  const [, , ...deep] = await places();
  await nothingFor(page, 300);
  expect(await places()).toEqual(expect.arrayContaining([...deep]));
  expect(deep).not.toEqual(flat);
});

test("somebody who can't see it goes through it as a table", async ({ page }) => {
  await open(page);
  const table = chart(page).getByRole("table", { name: "Power of a day" });
  await expect(table.getByRole("row")).toHaveCount(5);
  await expect(table.getByRole("rowheader")).toHaveText(["Cranes", "Boats", "Shops", "Rest"]);
  await expect(table.getByRole("columnheader").last()).toHaveText("Highest");
  await set(page, { path: ["Boats"] });
  await expect(table.getByRole("rowheader")).toHaveText(["Boats 0", "Boats 1", "Boats 2"]);
});

test("a chart remembers by itself where somebody is, when no code does", async ({ page }) => {
  await open(page, { isFree: true });
  await name(page, "Shops").click();
  await rests(page);
  const pale = (): Promise<string> => photoOf(page).then((photo) => photo.toString("base64"));
  const chosen = await pale();
  await chart(page).focus();
  await page.keyboard.press("Escape");
  await rests(page);
  expect(await pale()).not.toBe(chosen);
  expect((await now(page)).view).toEqual({});
});

test("without a graphics card it's an SVG from the front, and one can use it all the same", async ({
  page,
}) => {
  await open(page, {}, true);
  await expect(chart(page).locator("svg").first()).toBeVisible();
  await expect(page.locator("canvas:not([hidden])")).toHaveCount(0);
  const before = await chart(page).locator(".qd-sketch").innerHTML();
  await name(page, "Boats").click();
  await expect(name(page, "Boats")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => chart(page).locator(".qd-sketch").innerHTML()).not.toBe(before);
  await chart(page).focus();
  await page.keyboard.press("ArrowLeft");
  // A name stands at the end of its lane here as well. So the mouse was at the last moment, and this is the one before.
  await expectAt(page, { view: { at: 86_400 - 300, chosen: "Boats" } });
  await page.keyboard.press("Enter");
  await expectAt(page, { path: ["Boats"] });
});
