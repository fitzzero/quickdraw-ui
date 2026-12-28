// The same with real hands: a wheel, and a finger that is still down when something comes in.
import { type CDPSession, expect, type Page, test } from "playwright/test";
import {
  always,
  drawn,
  expectEnd,
  fromEnd,
  keeps,
  messages,
  openTalk,
  seenIn,
  write,
} from "./talk";

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});
/** Waits until nothing moves any more. The page counts that in its own pictures, however slowly those come. */
async function rests(page: Page): Promise<number> {
  await messages(page).evaluate(async (view) => {
    let last = view.scrollTop;
    // Whoever has just turned a wheel hasn't moved anything yet. So it also has to rest for a while.
    let since = performance.now();
    for (let still = 0; still < 10 || performance.now() - since < 300; still++) {
      await new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      });
      if (view.scrollTop !== last) {
        [last, still, since] = [view.scrollTop, 0, performance.now()];
      }
    }
  });
  return fromEnd(page);
}

always("whoever reads with a wheel stays there, until they are at the end again", async (page) => {
  await messages(page).hover();
  for (let k = 0; k < 4; k++) {
    await page.mouse.wheel(0, -300);
  }
  expect(await rests(page)).toBeGreaterThan(900);
  await keeps(page, () => write(page, "One more"));
  await keeps(page, () => write(page, "And another one"));
  await page.mouse.wheel(0, 30_000);
  expect(await rests(page)).toBeCloseTo(0, 0);
  await write(page, "Hello");
  await expectEnd(page, "Hello");
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("nothing jumps below a finger that pulls the list", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chrome lets a test do that");
    await openTalk(page);
    const hand = await page.context().newCDPSession(page);
    const [from, step] = [200, 20];
    const at = (k: number): number => from + k * step;
    await touch(hand, "Start", at(0));
    await touch(hand, "Move", at(1));
    await touch(hand, "Move", at(2));
    await drawn(page);
    const { y } = (await seenIn(page))[1]?.clip ?? { y: 0 };
    const row = await messages(page)
      .locator(".r > *")
      .nth((await seenIn(page))[1]?.at ?? 0)
      .elementHandle();
    for (let k = 3; k <= 20; k++) {
      await touch(hand, "Move", at(k));
      if (k % 5 === 0) {
        // In the middle of that, somebody else writes.
        await write(page, `Message ${k}`);
      }
      await drawn(page);
      const now = (await row?.boundingBox())?.y ?? 0;
      expect(Math.abs(now - y - (k - 2) * step), `after ${k} steps`).toBeLessThan(2);
    }
    await touch(hand, "End");
    await rests(page);
    await keeps(page, () => write(page, "One more"));
  });
});
const touch = (hand: CDPSession, type: "Start" | "Move" | "End", y = 0): Promise<unknown> =>
  hand.send("Input.dispatchTouchEvent", {
    type: `touch${type}`,
    touchPoints: type === "End" ? [] : [{ x: 195, y }],
  });
