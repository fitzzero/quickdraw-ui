// What each small thing costs, in counts, because those are the same on every machine. While nothing
// changes, nothing of ours runs at all.
import { expect, type Page, test } from "playwright/test";
import type { Setter, State } from "../demo/team/main";

interface Counts {
  /** Pictures that were drawn. */
  pictures: number;
  /** Frames in which something of ours ran. */
  frames: number;
  /** Changes to the HTML. */
  writes: number;
}
type Counted = Window & { counts: Counts };
type Hatch = Window & { set: Setter<State> };

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const counts: Counts = { pictures: 0, frames: 0, writes: 0 };
    Object.assign(window, { counts });
    const { prototype } = WebGL2RenderingContext;
    const paint = prototype.drawArraysInstanced;
    prototype.drawArraysInstanced = function draw(...shapes): void {
      counts.pictures++;
      paint.apply(this, shapes);
    };
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (then) =>
      ask((time) => {
        counts.frames++;
        then(time);
      });
    window.addEventListener("load", () => {
      const what = { subtree: true, childList: true, characterData: true, attributes: true };
      const add = (records: readonly MutationRecord[]): void => {
        counts.writes += records.length;
      };
      const board = document.getElementById("board")?.firstElementChild?.shadowRoot;
      const seen = document.getElementById("app") ?? board?.querySelector(".bubbles");
      new MutationObserver(add).observe(seen as Element, what);
    });
  });
});
const now = (page: Page): Promise<Counts> =>
  page.evaluate(() => ({ ...(window as unknown as Counted).counts }));
/** Does something, and finds out that it costs so much, and nothing more a bit later. */
async function costs(
  page: Page,
  what: () => Promise<unknown>,
  wanted: Partial<Counts>,
): Promise<void> {
  // Whatever came before has been drawn by then.
  await page.evaluate(
    () =>
      new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      }),
  );
  const before = await now(page);
  const since = async (): Promise<Counts> => {
    const { pictures, frames, writes } = await now(page);
    return {
      pictures: pictures - before.pictures,
      frames: frames - before.frames,
      writes: writes - before.writes,
    };
  };
  await what();
  await expect.poll(since).toMatchObject(wanted);
  await page.waitForTimeout(200);
  expect(await since()).toMatchObject(wanted);
}
/** Waits until no frame has come for a moment. On a slow machine, the first letters take their time. */
async function quiet(page: Page): Promise<void> {
  let last = -1;
  const isQuiet = async (): Promise<boolean> => {
    const { frames } = await now(page);
    const isSame = frames === last;
    last = frames;
    return isSame;
  };
  await expect.poll(isQuiet, { intervals: [400] }).toBe(true);
}
const openChats = async (page: Page, every = 0): Promise<void> => {
  await page.goto(`/chats/index.html?shipped&every=${every}`);
  await expect(page.locator("canvas")).toBeVisible();
};
const NOTHING = { pictures: 0, frames: 0, writes: 0 };
const PICTURE = { pictures: 1, frames: 1 };

test("nothing runs while nothing changes", async ({ page }) => {
  await openChats(page);
  await costs(page, () => page.waitForTimeout(1000), NOTHING);
  // Nor while somebody only looks for something with the mouse.
  await costs(page, () => page.mouse.move(200, 600, { steps: 10 }), NOTHING);
});

test("one change is one picture", async ({ page }) => {
  await openChats(page);
  await page.mouse.move(337, 40);
  await costs(page, () => page.mouse.down(), { ...PICTURE, writes: 0 });
  // The button comes up again, and the dialog opens. One picture shows both.
  await costs(page, () => page.mouse.up(), PICTURE);
  // The first letter wakes the button below. The field shows the others by itself.
  await costs(page, () => page.keyboard.press("a"), { ...PICTURE, writes: 1 });
  await costs(page, () => page.keyboard.press("a"), NOTHING);
  await costs(page, () => page.keyboard.press("Escape"), PICTURE);
  await page.getByRole("textbox", { name: "Write a message" }).click();
  await page.keyboard.press("a");
  // Nothing on the page is different but a chat that has come.
  await costs(page, () => page.keyboard.press("Enter"), PICTURE);
});

test("a new size of the window is one picture as well", async ({ page }) => {
  await openChats(page);
  const narrower = (): Promise<void> => page.setViewportSize({ width: 360, height: 700 });
  await costs(page, narrower, { pictures: 1 });
  // Also when something else changes in the same moment.
  await page.goto("/team/index.html");
  await expect(page.locator("canvas")).toBeVisible();
  const both = (): Promise<void> =>
    page.evaluate(() => {
      (window as unknown as Hatch).set(() => ({ said: "Narrower" }));
      (document.getElementById("app") as HTMLElement).style.width = "300px";
    });
  await costs(page, both, { pictures: 1 });
});

test("a chat that changes writes only its own row", async ({ page }) => {
  await openChats(page, 300);
  const before = await now(page);
  await expect.poll(async () => (await now(page)).pictures - before.pictures).toBeGreaterThan(3);
  const { pictures, frames, writes } = await now(page);
  expect(frames - before.frames).toBe(pictures - before.pictures);
  // The dot comes or goes, and nothing else is touched. A browser tells about that a bit later, so at
  // the edges one may be counted without the other.
  const more = writes - before.writes - (pictures - before.pictures);
  expect(Math.abs(more)).toBeLessThanOrEqual(1);
});

test("20 remarks and a question go along with the view, and nothing is laid out for that", async ({
  page,
  browserName,
}) => {
  const [boxes, notes] = [Array.from({ length: 20 }, (_, k) => `Box ${k}`), new Array<unknown>()];
  for (const name of boxes) {
    notes.push({ id: name, says: `About ${name}`, on: `Page.${name}`, by: "Ada" });
  }
  notes.push({ id: "asked", says: "What is this for?", on: "Page.Box 3", by: "Eva", asks: true });
  const text = `Page: screen, 390 x 844\n${boxes.map((name) => `  ${name}: 24 high\n`).join("")}`;
  await page.addInitScript(
    (kept) => localStorage.setItem("quickdraw-board", kept),
    JSON.stringify({ n: 0, text, beside: { notes } }),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/board/index.html");
  await expect(page.locator(".dots")).toHaveCount(20);
  await expect(page.locator(".bubble.asks")).toBeVisible();
  await page.mouse.move(200, 400);
  await quiet(page);
  await costs(page, () => page.waitForTimeout(1000), NOTHING);
  const isChrome = browserName === "chromium";
  const chrome = isChrome ? await page.context().newCDPSession(page) : undefined;
  await chrome?.send("Performance.enable");
  const layouts = async (): Promise<number> => {
    const { metrics } = (await chrome?.send("Performance.getMetrics")) ?? { metrics: [] };
    return metrics.find(({ name }) => name === "LayoutCount")?.value ?? 0;
  };
  const before = await layouts();
  // Each dot, the bubble and its line, and they only get another `transform`.
  const moved = { pictures: 1, frames: 1, writes: 22 };
  for (const [x, y] of [
    [8, 0],
    [0, 12],
    [-20, 6],
  ] as const) {
    await costs(page, () => page.mouse.wheel(x, y), moved);
  }
  expect(await layouts()).toBe(before);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true });

  test("a finger that begins to swipe holds down nothing", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
    // The player waits a moment before a finger counts. Ten times that, and no busy machine gets between.
    await page.addInitScript(() => {
      const wait = window.setTimeout.bind(window);
      window.setTimeout = ((then: () => void, time = 0) =>
        wait(then, time > 0 && time < 100 ? time * 10 : time)) as typeof window.setTimeout;
    });
    await openChats(page);
    const hand = await page.context().newCDPSession(page);
    const touch = (type: string, y?: number): Promise<unknown> =>
      hand.send("Input.dispatchTouchEvent", {
        type: `touch${type}` as "touchStart",
        touchPoints: y === undefined ? [] : [{ x: 150, y }],
      });
    await costs(page, () => touch("Start", 500), NOTHING);
    for (let y = 490; y > 400; y -= 10) {
      await touch("Move", y);
    }
    await touch("End");
    const top = (): Promise<number> => page.locator(".v").evaluate(({ scrollTop }) => scrollTop);
    await expect.poll(top).toBeGreaterThan(30);
    await page.waitForTimeout(500);
    // A finger that stays shows what it holds. When it lets go, the chat goes to the top, and then it
    // looks like all others again.
    await costs(page, () => touch("Start", 300), { pictures: 1 });
    await costs(page, () => touch("End"), { pictures: 2 });
  });
});
