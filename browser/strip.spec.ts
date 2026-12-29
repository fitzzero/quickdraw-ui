// What code draws is there whoever draws the page, and it's the same everywhere: as a row of a list, on a panel at an angle, in a
// list with round corners and behind the page. That also holds when the graphics card goes, and for a finger that goes along it.
import { expect, type Page, test } from "playwright/test";
import { expectBoth } from "./looks";
import { colorsAt, photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { App, State } from "./strip-app";
import { drawn } from "./talk";
import { PATIENT } from "./waits";

type Shown = Window & { app: App };
type Rect = Pick<DOMRect, "x" | "y" | "width" | "height">;
const SIZE = { width: 900, height: 480 };
/** Three in the strip, one on the panel, twelve in the list, and the one behind the page. */
const ALL = 3 + 1 + 12 + 1;
const [BLUE, STRIP, SAND] = ["#4a78f0", "#f6f4ef", "#f3ead2"];
test.use({ viewport: SIZE });

async function open(page: Page, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "strip-app.ts", [SIZE.width, SIZE.height], isPlain);
  await drawn(page);
}
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Shown).app.set(() => next), change);
const pressed = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.pressed.splice(0));
const frames = (page: Page) => page.locator(".qd-sketch");
/** What somebody sees in the first of the strip, on its left and on its right, on the panel, and behind the page. */
async function seen(page: Page): Promise<readonly string[]> {
  const boxOf = (name: string): Promise<Rect> =>
    page
      .getByRole("img", { name: new RegExp(`^${name},`) })
      .evaluate((box) => box.getBoundingClientRect().toJSON() as Rect);
  const [first, meter] = [await boxOf("Chart 1"), await boxOf("Meter")];
  const inside = ({ x, y, width, height }: Rect, part: number): readonly [number, number] => [
    Math.round(x + width * part),
    Math.round(y + height / 2),
  ];
  const at = [inside(first, 0.1), inside(first, 0.95), inside(meter, 0.1), [7, 240]] as const;
  return colorsAt(page, await photoOf(page), at);
}
/** The numbers of the SVG in a box: for which size it's drawn, and how wide its first shape is. */
const svgIn = (page: Page, name: string): Promise<readonly [box: string | null, wide: number]> =>
  page.getByRole("img", { name: new RegExp(`^${name},`) }).evaluate((box) => {
    const svg = box.querySelector("svg");
    return [
      svg?.getAttribute("viewBox") ?? null,
      Number(svg?.querySelector("rect")?.getAttribute("width")),
    ];
  });

for (const isPlain of [false, true]) {
  test(`code draws the rows of a list from the first page on${isPlain ? ", without the engine" : ""}`, async ({
    page,
  }) => {
    await open(page, isPlain);
    expect(await seen(page)).toEqual([BLUE, STRIP, BLUE, SAND]);
    await page.getByRole("button", { name: "Last" }).click();
    expect(await pressed(page)).toEqual(["Last"]);
  });
}

test("where the browser draws the page, all of them change with it", async ({ page }) => {
  await open(page, true);
  expect(await svgIn(page, "Chart 1")).toEqual(["0 0 80 40", 40]);
  await set(page, { level: 0.9 });
  await expect(page.getByRole("img", { name: "Chart 1, 90 %" })).toBeVisible();
  await drawn(page);
  expect(await svgIn(page, "Chart 1")).toEqual(["0 0 80 40", 72]);
  // Only what lies behind the page is another one.
  await set(page, { behind: 0x9fd8c0ff });
  await drawn(page);
  expect((await seen(page)).at(-1)).toBe("#9fd8c0");
  await set(page, { behind: undefined });
  await drawn(page);
  await expect(frames(page)).toHaveCount(ALL - 1);
  // Nothing in the page has changed, and code asks for all of them once more.
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    app.tint.ink = 0x2aa87cff;
    app.playing.redraw();
  });
  await drawn(page);
  expect((await seen(page))[0]).toBe("#2aa87c");
});

test("without a graphics card, and while a program isn't ready, the browser has all of them", async ({
  page,
}) => {
  await open(page);
  await expect(frames(page)).toHaveCount(0);
  const before = await seen(page);
  await page.evaluate(() => {
    const card = document.querySelector("canvas")?.getContext("webgl2");
    const lose = card?.getExtension("WEBGL_lose_context");
    Object.assign(window, { giveBack: () => lose?.restoreContext() });
    lose?.loseContext();
  });
  await expect(page.locator("canvas")).toBeHidden();
  await expect(frames(page)).toHaveCount(ALL);
  expect(await seen(page)).toEqual(before);
  // They go on with the page there as well.
  await set(page, { level: 0.25 });
  await expect(page.getByRole("img", { name: "Meter, 25 %" })).toBeVisible();
  await drawn(page);
  expect((await svgIn(page, "Chart 2"))[1]).toBe(20);
});

test("on a panel at an angle, it's drawn for the box that it's in", async ({ page }) => {
  await open(page, true);
  const [size, [box]] = [
    await page
      .getByRole("img", { name: /^Meter/ })
      .evaluate((one) => [(one as HTMLElement).offsetWidth, (one as HTMLElement).offsetHeight]),
    await svgIn(page, "Meter"),
  ];
  expect(size[1]).toBe(12);
  expect(box).toBe(`0 0 ${size.join(" ")}`);
});

