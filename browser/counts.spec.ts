// What each small thing costs, in counts, because those are the same on every machine. While nothing
// changes, nothing of ours runs at all.
import { expect, type Page, test } from "playwright/test";

interface Counts {
  /** Pictures that were drawn. */
  pictures: number;
  /** Frames in which something of ours ran. */
  frames: number;
  /** Changes to the HTML. */
  writes: number;
}
type Counted = Window & { counts: Counts };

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
      new MutationObserver(add).observe(document.getElementById("app") as Element, what);
    });
  });
});
/** Counts while something happens, and a bit longer. */
async function count(page: Page, what: () => Promise<unknown>, wait = 200): Promise<Counts> {
  const now = (): Promise<Counts> =>
    page.evaluate(() => ({ ...(window as unknown as Counted).counts }));
  const before = await now();
  await what();
  await page.waitForTimeout(wait);
  const after = await now();
  const change = (name: keyof Counts): number => after[name] - before[name];
  return {
    pictures: change("pictures"),
    frames: change("frames"),
    writes: change("writes"),
  };
}
const openChats = async (page: Page, every = 0): Promise<void> => {
  await page.goto(`/chats/index.html?shipped&every=${every}`);
  await expect(page.locator("canvas")).toBeVisible();
  await page.waitForTimeout(200);
};

test("nothing runs while nothing changes", async ({ page }) => {
  await openChats(page);
  const none = { pictures: 0, frames: 0, writes: 0 };
  expect(await count(page, () => page.waitForTimeout(1000))).toEqual(none);
  // Nor while somebody only looks for something with the mouse.
  const move = (): Promise<void> => page.mouse.move(200, 600, { steps: 10 });
  expect(await count(page, move)).toEqual(none);
});

test("one change is one picture", async ({ page }) => {
  await openChats(page);
  await page.mouse.move(337, 40);
  const down = await count(page, () => page.mouse.down());
  expect(down).toMatchObject({ pictures: 1, frames: 1, writes: 0 });
  // The button comes up again, and the dialog opens. One picture shows both.
  expect(await count(page, () => page.mouse.up())).toMatchObject({ pictures: 1, frames: 1 });
  // The first letter wakes the button below. The field shows the others by itself.
  const type = (): Promise<void> => page.keyboard.press("a");
  expect(await count(page, type)).toMatchObject({ pictures: 1, frames: 1, writes: 1 });
  expect(await count(page, type)).toMatchObject({ pictures: 0, frames: 0, writes: 0 });
  const escape = (): Promise<void> => page.keyboard.press("Escape");
  expect(await count(page, escape)).toMatchObject({ pictures: 1, frames: 1 });
  await page.getByRole("textbox", { name: "Write a message" }).click();
  await type();
  // Nothing on the page is different but a chat that has come.
  const enter = (): Promise<void> => page.keyboard.press("Enter");
  expect(await count(page, enter)).toMatchObject({ pictures: 1, frames: 1 });
});

test("a chat that changes writes only its own row", async ({ page }) => {
  await openChats(page, 400);
  const { pictures, frames, writes } = await count(page, () => page.waitForTimeout(1900), 0);
  expect(pictures).toBeGreaterThanOrEqual(4);
  expect(frames).toBe(pictures);
  // The dot comes or goes, and nothing else is touched. A browser tells about that a bit later, so at
  // the edges one may be counted without the other.
  expect(Math.abs(writes - pictures)).toBeLessThanOrEqual(1);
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
    const swipe = async (): Promise<void> => {
      await touch("Start", 500);
      await page.waitForTimeout(30);
    };
    expect(await count(page, swipe, 0)).toMatchObject({ pictures: 0 });
    for (let y = 490; y > 400; y -= 10) {
      await touch("Move", y);
    }
    await touch("End");
    await page.waitForTimeout(300);
    expect(await page.locator(".v").evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(30);
    // A finger that stays shows what it holds. When it lets go, the chat goes to the top, and then it
    // looks like all others again.
    expect(await count(page, () => touch("Start", 300), 1000)).toMatchObject({ pictures: 1 });
    expect(await count(page, () => touch("End"), 1000)).toMatchObject({ pictures: 2 });
  });
});
