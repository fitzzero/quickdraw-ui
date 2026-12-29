// A box that is `placed` stands where code draws around it: one sees it there, presses it there, and Tab gets to it. Without a
// place, it isn't there for anybody.
import { expect, type Locator, type Page, test } from "playwright/test";
import { colorsAt, photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { App, State } from "./seats-app";
import { drawn } from "./talk";

type Shown = Window & { app: App };
const SIZE = { width: 900, height: 700 };
test.use({ viewport: SIZE });

async function open(page: Page, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "seats-app.ts", [SIZE.width, SIZE.height], isPlain);
  await drawn(page);
}
async function set(page: Page, change: Partial<State>): Promise<void> {
  await page.evaluate((next) => (window as unknown as Shown).app.set(() => next), change);
  await drawn(page);
}
const pressed = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.pressed.splice(0));
/** Where the browser has this one. */
async function boxOf(
  one: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  return (await one.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
}
interface Spot {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  /** What the browser finds there. */
  readonly found: string | undefined;
}
/** Where the scene wants each name, and what somebody would press there. The clock lies over all of them. */
const spots = (page: Page): Promise<readonly Spot[]> =>
  page.evaluate(() => {
    const buttons = [...document.querySelectorAll("button")];
    const clock = buttons.find(({ textContent }) => textContent === "Stop")?.parentElement;
    return Object.entries((window as unknown as Shown).app.wanted).map(([name, [x, y]]) => {
      const there = document.elementFromPoint(x, y);
      const found = there?.closest("button")?.textContent ?? undefined;
      return { name, x, y, found: clock?.contains(there) ? "The clock 99" : found };
    });
  });
/** Something else lies over it there: the later one of two does. */
const isBelow = ({ name, found }: Spot): boolean =>
  found !== undefined && Number(found.split(" ").at(-1)) > Number(name.split(" ").at(-1));

test("each name is where the scene wants it, in the picture and for a hand, while all of it turns", async ({
  page,
}) => {
  await open(page);
  for (const turn of [0, 0.4, 1.9, 3.1]) {
    await set(page, { turn });
    const all = await spots(page);
    expect(all).toHaveLength(40);
    expect(all.filter((one) => one.found !== one.name && !isBelow(one))).toEqual([]);
    // It's white around its words, and one sees that a bit inside of its left edge. The scene itself is another color.
    const free = all.filter(({ name, found }) => name === found).slice(0, 12);
    const boxes = await Promise.all(
      free.map(({ name }) => page.getByRole("button", { name, exact: true }).boundingBox()),
    );
    const inside = boxes.map(
      (box) =>
        [Math.round(box?.x ?? 0) + 4, Math.round((box?.y ?? 0) + (box?.height ?? 0) / 2)] as const,
    );
    const colors = await colorsAt(page, await photoOf(page), inside);
    expect(
      colors.filter((color) => color !== "#ffffff").length,
      `${turn}: ${colors.join(" ")}`,
    ).toBeLessThan(4);
  }
  const [free] = (await spots(page)).filter(({ name, found }) => name === found);
  await page.mouse.click(free?.x ?? 0, free?.y ?? 0);
  expect(await pressed(page)).toEqual([free?.name]);
});

test("names that come later are there as well, and one without a place is for nobody", async ({
  page,
}) => {
  await open(page);
  await set(page, { count: 80 });
  const all = await spots(page);
  expect(all).toHaveLength(80);
  expect(all.filter((one) => one.found !== one.name && !isBelow(one))).toEqual([]);
  await set(page, { count: 4, without: [1], pale: 2 });
  await expect(page.getByRole("button", { name: "Name 0" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Name 1" })).toHaveCount(0);
  // The keys go through all others in the order of the drawing, and somebody sees where they are.
  await page.getByRole("button", { name: "First" }).focus();
  const order: (string | undefined)[] = [];
  for (let press = 0; press < 5; press++) {
    await page.keyboard.press("Tab");
    order.push(await page.evaluate(() => document.activeElement?.textContent ?? undefined));
  }
  expect(order).toEqual(["Last", "Name 0", "Name 2", "Name 3", "Stop"]);
  await page.keyboard.press("Enter");
  expect(await pressed(page)).toEqual(["Stop"]);
  // It gets a place again, and it's the same one.
  await set(page, { without: [] });
  await expect(page.getByRole("button", { name: "Name 1" })).toBeVisible();
});

for (const isPlain of [false, true]) {
  test(`whoever has the focus in one that loses its place waits beside it${isPlain ? ", without the engine" : ""}`, async ({
    page,
  }) => {
    await open(page, isPlain);
    await set(page, { count: 4 });
    const name = (id: number): Locator =>
      page.getByRole("button", { name: `Name ${id}`, exact: true });
    const at = (): Promise<string> =>
      page.evaluate(() => {
        const now = document.activeElement ?? document.body;
        return `${now.getAttribute("role") ?? now.localName} ${now.matches(":focus-visible")}`;
      });
    await name(0).focus();
    await page.keyboard.press("Tab");
    await expect(name(1)).toBeFocused();
    await set(page, { without: [1] });
    // It's right behind that name. No key does anything there, and nobody sees a ring.
    expect(await at()).toBe("note false");
    await page.keyboard.press("Enter");
    expect(await pressed(page)).toEqual([]);
    await set(page, { without: [2] });
    await expect(name(1)).toBeFocused();
    expect(await at()).toBe("button true");
    // Whoever goes on meanwhile stays where they are.
    await set(page, { without: [1] });
    await page.keyboard.press("Tab");
    await expect(name(2)).toBeFocused();
    await set(page, { without: [] });
    await expect(name(2)).toBeFocused();
    // The same goes for what stands in such a box.
    await page.getByRole("button", { name: "Stop" }).focus();
    await set(page, { hasClock: false });
    expect(await at()).toBe("note false");
    await set(page, { hasClock: true });
    await expect(page.getByRole("button", { name: "Stop" })).toBeFocused();
    await expect(page.getByRole("note")).toHaveCount(0);
    // It can also go for good meanwhile, with all others.
    await name(3).focus();
    await set(page, { without: [3] });
    await set(page, { count: 0 });
    expect(await at()).not.toMatch(/^(body|button|note)/);
  });
}

test("a box that stands by itself goes there with all that is on it", async ({ page }) => {
  await open(page);
  const scene = await boxOf(page.getByRole("img", { name: "Names around a clock" }));
  const clock = await boxOf(page.getByText("12:30").locator("xpath=.."));
  expect(clock.x + 45).toBeCloseTo(scene.x + scene.width / 2, 0);
  expect(clock.y + clock.height).toBeCloseTo(scene.y + scene.height - 4, 0);
  await page.getByRole("button", { name: "Stop" }).click();
  expect(await pressed(page)).toEqual(["Stop"]);
  // The scene knows how large a name is that it has to find room for.
  const name = await boxOf(page.getByRole("button", { name: "Name 0" }));
  const [size] = await page.evaluate(() => (window as unknown as Shown).app.sizes);
  expect(size).toEqual({
    wide: expect.closeTo(name.width, 0),
    high: expect.closeTo(name.height, 0),
  });
});

for (const isPlain of [false, true]) {
  test(`the words of a name have the color that the scene gives them${isPlain ? ", without the engine" : ""}`, async ({
    page,
  }) => {
    await open(page, isPlain);
    // Two that lie far outside, so nothing else is on them.
    const [own, other] = ["Name 38", "Name 39"].map((name) =>
      page.getByRole("button", { name, exact: true }),
    ) as [Locator, Locator];
    /** How many points of a name are red, and how many are as dark as all other words. */
    const inksOf = async (one: Locator): Promise<readonly [red: number, dark: number]> => {
      const { x, y, width, height } = await boxOf(one);
      const points = Array.from({ length: Math.floor(width) * Math.floor(height) }, (_, k) => {
        const across = Math.floor(width);
        return [Math.ceil(x) + (k % across), Math.ceil(y) + Math.floor(k / across)] as const;
      });
      const colors = await colorsAt(page, await photoOf(page), points);
      const parts = colors.map((color) =>
        [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16)),
      );
      const isRed = ([red = 0, green = 0, blue = 0]: readonly number[]): boolean =>
        red > 180 && green < 120 && blue < 120;
      const isDark = (all: readonly number[]): boolean => Math.max(...all) < 120;
      return [parts.filter(isRed).length, parts.filter(isDark).length];
    };
    const [none, dark] = await inksOf(own);
    expect([none, dark > 20]).toEqual([0, true]);
    await set(page, { red: 38 });
    const [red, left] = await inksOf(own);
    expect([red > 20, left]).toEqual([true, 0]);
    // The next one has it, and then nobody has it any more.
    await set(page, { red: 39 });
    expect((await inksOf(own))[0]).toBe(0);
    expect((await inksOf(other))[0]).toBeGreaterThan(20);
    await set(page, { red: undefined });
    expect([await inksOf(own), (await inksOf(other))[0]]).toEqual([[0, dark], 0]);
    // And nothing of it stays when the other one draws the page.
    await set(page, { red: 38 });
    await page.evaluate(
      (isOn) => (window as unknown as Shown).app.playing.setPlain(!isOn),
      isPlain,
    );
    await drawn(page);
    expect((await inksOf(own))[0]).toBeGreaterThan(20);
  });
}

test("they stand at the same places while the browser draws the page, and in their row on paper", async ({
  page,
}) => {
  await open(page, true);
  const placesOf = async (): Promise<readonly (readonly [number, number])[]> => {
    const all = await page.getByRole("button", { name: /^Name/ }).all();
    const boxes = await Promise.all(all.map(boxOf));
    return boxes.map(({ x, y }) => [x, y] as const);
  };
  const plain = await placesOf();
  expect(new Set(plain.map(([, y]) => Math.round(y))).size).toBeGreaterThan(20);
  await page.evaluate(() => (window as unknown as Shown).app.playing.setPlain(false));
  await expect(page.locator("canvas")).toBeVisible();
  await drawn(page);
  const engine = await placesOf();
  expect(engine).toHaveLength(plain.length);
  for (const [k, [x, y]] of engine.entries()) {
    const [left = 0, top = 0] = plain[k] ?? [];
    expect(Math.hypot(x - left, y - top), `Name ${k}`).toBeLessThan(1);
  }
  // Nobody knows how large a page is on paper before it's printed.
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  expect(new Set((await placesOf()).map(([, y]) => Math.round(y))).size).toBe(1);
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await drawn(page);
  expect(await placesOf()).toEqual(engine);
});
