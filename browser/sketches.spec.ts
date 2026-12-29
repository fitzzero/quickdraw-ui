// What code draws into a box goes wherever that box goes, and lies below whatever lies over it. And it's only drawn again when
// it has changed: neither for a hand that scrolls, nor for rows that glide.
import { expect, type Page, test } from "playwright/test";
import { colorsAt, photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { App } from "./sketch-app";
import { drawn } from "./talk";

type Shown = Window & { app: App };
const SIZE = { width: 462, height: 460 };
const [RED, BLUE] = ["#e0506e", "#4a78f0"];
test.use({ viewport: SIZE });

async function open(page: Page, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "sketch-app.ts", [SIZE.width, SIZE.height], isPlain);
  await drawn(page);
}
type Change = Parameters<App["set"]>[0] extends (state: infer S) => infer P ? [S, P] : never;
const set = (page: Page, change: Partial<Change[0]>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Shown).app.set(() => next), change);
const counts = (page: Page): Promise<App["drawn"]> =>
  page.evaluate(() => ({ ...(window as unknown as Shown).app.drawn }));
/** Where the browser has the picture of this row, on whole pixels. */
async function boxOf(
  page: Page,
  id: number,
): Promise<{ x: number; y: number; right: number; bottom: number }> {
  const box = await page.getByRole("img", { name: `The picture ${id}`, exact: true }).boundingBox();
  const { x = 0, y = 0, width = 0, height = 0 } = box ?? {};
  return { x, y, right: x + width, bottom: y + height };
}

/** The clock of the page stands still, but a browser says with a picture of its own that somebody has scrolled. */
async function scrollTo(page: Page, top: number): Promise<void> {
  await page
    .locator(".v")
    .first()
    .evaluate(async (list, to) => {
      const says = new Promise((then) => {
        list.addEventListener("scroll", then, { once: true });
      });
      list.scrollTop = to;
      await says;
    }, top);
  await page.clock.runFor(50);
}

test("a row that scrolls or glides takes its picture along, and nobody draws that again", async ({
  page,
}) => {
  await page.clock.install();
  await open(page);
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const before = await counts(page);
  const colorOf = (id: number): string => (id % 2 === 0 ? BLUE : RED);
  /** The first pixels of each picture are inside of its box, and right beside it is something else. */
  const look = async (ids: readonly number[]): Promise<void> => {
    const photo = await photoOf(page);
    for (const id of ids) {
      const { x, y, bottom } = await boxOf(page, id);
      const [left, top, end] = [Math.round(x) + 20, Math.round(y), Math.round(bottom)];
      // Its edge is a pixel wide, and lies on it.
      const places = [
        [left, top + 1],
        [left, end - 2],
        [left, top - 1],
        [left, end],
      ] as const;
      const [first, last, above, below] = await colorsAt(page, photo, places);
      expect([first, last], `${id} at ${top}`).toEqual([colorOf(id), colorOf(id)]);
      expect([above, below]).not.toContain(colorOf(id));
    }
  };
  await look([1, 2]);
  await scrollTo(page, 60);
  await look([1, 2, 3]);
  await scrollTo(page, 0);
  // The first two change places, and this is what one sees on the way.
  await set(page, { ids: [1, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] });
  for (const step of [16, 60, 60, 60, 200]) {
    await page.clock.runFor(step);
    const [one, other] = [await boxOf(page, 0), await boxOf(page, 1)];
    // While one lies over the other, only one of them can be there.
    await look(Math.abs(one.y - other.y) > 14 ? [0, 1, 2] : [2]);
  }
  // Only what has come into sight was drawn, and that once.
  const all = Object.entries(await counts(page));
  const since = all.map(([name, count]) => [name, count - (before[name] ?? 0)] as const);
  const again = since.filter(([, count]) => count > 0);
  expect(again.length).toBeGreaterThan(0);
  expect(again.filter(([name, count]) => Number(name) < 5 || count > 1)).toEqual([]);
});

test("only what has changed is drawn again, or all of it when code asks for that", async ({
  page,
}) => {
  await open(page);
  const before = await counts(page);
  const since = async (): Promise<App["drawn"]> => {
    const now = await counts(page);
    const all = Object.entries(now).map(
      ([name, count]) => [name, count - (before[name] ?? 0)] as const,
    );
    Object.assign(before, now);
    return Object.fromEntries(all.filter(([, count]) => count > 0));
  };
  // The state is another one, but no picture is.
  await set(page, { isAsked: false });
  await drawn(page);
  expect(await since()).toEqual({});
  await set(page, { level: 1 });
  await drawn(page);
  const rows = Object.keys(await since());
  expect(rows.length).toBeGreaterThan(3);
  expect(rows.filter((name) => Number.isNaN(Number(name)))).toEqual([]);
  await page.evaluate(() => (window as unknown as Shown).app.playing.redraw());
  await drawn(page);
  expect(await since()).toMatchObject({ behind: 1, Boxes: 1, Lines: 1, Glass: 1, Lights: 1, 0: 1 });
});

test("code says how often at most it needs another picture", async ({ page }) => {
  await open(page);
  await set(page, { how: { every: 100 } });
  await drawn(page);
  // For a second, and on a busy machine until some have come. However long that takes, there is never more than one in 100 ms.
  const [count, took] = await page.evaluate(async () => {
    const { app } = window as unknown as Shown;
    const before = app.drawn["behind"] ?? 0;
    const start = performance.now();
    const since = (): number => (app.drawn["behind"] ?? 0) - before;
    while (performance.now() - start < 1000 || since() <= 3) {
      app.playing.redraw();
      await new Promise((then) => {
        requestAnimationFrame(then);
      });
    }
    return [since(), performance.now() - start] as const;
  });
  expect(count).toBeLessThanOrEqual(Math.ceil(took / 100) + 1);
});

test("whatever lies over a page lies over all of it, and what is behind the page below its boxes", async ({
  page,
}) => {
  await open(page);
  const { x, y } = await boxOf(page, 0);
  // In the first meter, beside the list, and in a row.
  const at = [
    [Math.round(x) + 9, Math.round(y) + 5],
    [6, 230],
    [150, 320],
  ] as const;
  const seen = async (): Promise<readonly string[]> => colorsAt(page, await photoOf(page), at);
  const [meter, sheet, item] = await seen();
  expect([meter, sheet]).toEqual([BLUE, "#f3ead2"]);
  expect(item).not.toBe(sheet);
  await set(page, { isAsked: true });
  await drawn(page);
  expect(await seen()).toEqual(["#ffffff", sheet, item]);
  await set(page, { isAsked: false, isBehind: false });
  await drawn(page);
  const [again, without] = await seen();
  expect(again).toBe(BLUE);
  expect(without).not.toBe(sheet);
});

for (const isPlain of [false, true]) {
  test(`code hears where the mouse is, and a finger${isPlain ? ", without the engine" : ""}`, async ({
    page,
  }) => {
    await open(page, isPlain);
    const { x, y } = await boxOf(page, 1);
    const heard = (): Promise<App["pointed"]> =>
      page.evaluate(() => (window as unknown as Shown).app.pointed.splice(0));
    await page.mouse.move(x + 40, y + 5);
    expect((await heard()).at(-1)).toEqual(["1", [40, 5]]);
    // Beside it, one sees the row. That's a box, so what lies behind the page hears nothing.
    await page.mouse.move(x - 20, y + 5);
    expect(await heard()).toEqual([["1", undefined]]);
    await page.mouse.move(6, 300);
    expect((await heard()).at(-1)).toEqual(["behind", [6, 300]]);
    await page.mouse.move(SIZE.width + 90, 300);
    await page.evaluate(() => {
      const touch = (name: string, target: Element, clientX: number, clientY: number): boolean =>
        target.dispatchEvent(
          new PointerEvent(name, { clientX, clientY, pointerType: "touch", bubbles: true }),
        );
      const box = document.querySelector("[aria-label='The picture 2']") as HTMLElement;
      const { left, top } = box.getBoundingClientRect();
      touch("pointerdown", box, left + 30, top + 4);
      touch("pointerup", box, left + 30, top + 4);
    });
    const [down, up] = (await heard()).slice(-2);
    expect([down, up]).toEqual([
      ["2", [30, 4]],
      ["2", undefined],
    ]);
  });
}

test("when the code of one fails, only its own box stays empty, and the console says why", async ({
  page,
}) => {
  const errors: string[] = [];
  await runApp(page, "sketch-app.ts", [SIZE.width, SIZE.height], false);
  page.on("pageerror", ({ message }) => errors.push(message));
  await drawn(page);
  await set(page, { wrong: 1 });
  await drawn(page);
  const [good, wrong] = [await boxOf(page, 0), await boxOf(page, 1)];
  const [here, there] = await colorsAt(page, await photoOf(page), [
    [Math.round(good.x) + 9, Math.round(good.y) + 5],
    [Math.round(wrong.x) + 9, Math.round(wrong.y) + 5],
  ]);
  expect(here).toBe(BLUE);
  expect([RED, "#d8d4ca"]).not.toContain(there);
  expect(new Set(errors)).toEqual(new Set(["no numbers"]));
  await expect(page.getByText("Item 1", { exact: true })).toBeAttached();
});

test("it's an SVG when the engine can't draw, and after the page has ended", async ({ page }) => {
  await open(page);
  await expect(page.locator(".qd-sketch")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Shown).app.playing.setPlain(true));
  await expect(page.locator(".qd-sketch")).toHaveCount(12 + 4 + 1);
  await page.evaluate(() => (window as unknown as Shown).app.playing.setPlain(false));
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".qd-sketch")).toHaveCount(0);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator(".qd-sketch")).toHaveCount(12 + 4 + 1);
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator(".qd-sketch")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Shown).app.playing.close());
  await expect(page.locator(".qd-sketch")).toHaveCount(12 + 4 + 1);
});
