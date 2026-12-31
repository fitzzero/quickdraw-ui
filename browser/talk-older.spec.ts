// Whoever asks for older messages goes on reading where they are. Until the server has answered, the button is off. By then, it
// stands far above them, with all of those that have come in between.
import { expect, type Locator, type Page, test } from "playwright/test";
import { messageOf } from "../demo/talk/screen";
import { layoutsOf } from "./counts";
import { now } from "./onward";
import { button, drawn, messages, type Talk } from "./talk";
import { focus } from "./waits";

const WINDOW = { width: 390, height: 700 };
test.use({ viewport: WINDOW, hasTouch: true });

const HANDS: Readonly<Record<string, (older: Locator) => Promise<void>>> = {
  "the mouse": (older) => older.click(),
  "a finger": (older) => older.tap(),
  Enter: (older) => older.page().keyboard.press("Enter"),
};
/** The message in the middle of what one sees, and where it stands. */
const readIn = (page: Page) =>
  messages(page).evaluateHandle((view) => {
    const { top, bottom } = view.getBoundingClientRect();
    const isBelow = (row: Element): boolean => row.getBoundingClientRect().top > (top + bottom) / 2;
    return [...view.querySelectorAll(".r>*")].find(isBelow) as Element;
  });
const topOf = (row: Awaited<ReturnType<typeof readIn>>): Promise<number> =>
  row.evaluate((one) => one.getBoundingClientRect().top);

for (const isPlain of [false, true]) {
  for (const [hand, press] of Object.entries(HANDS)) {
    const who = isPlain ? "browser" : "engine";
    test(`with ${hand}, nothing moves that one reads, and the button has the focus again (drawn by the ${who})`, async ({
      page,
    }) => {
      page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
      await page.clock.install();
      await page.goto(`/talk/index.html?every=0&older=300${isPlain ? "&plain" : ""}`);
      const older = button(page, "Older messages");
      await expect(older).toBeEnabled();
      // From here on, time only goes by when the test says so. On a busy machine, 300 milliseconds can be more than two seconds.
      await page.clock.pauseAt(Date.now() + 60_000);
      for (const count of [80, 130]) {
        await messages(page).evaluate((view) => {
          view.scrollTop = -view.scrollHeight;
        });
        if (hand === "Enter") {
          // Somebody has got there with Tab long before, and it's in sight.
          await focus(older);
        }
        await page.clock.runFor(300);
        const row = await readIn(page);
        const before = await topOf(row);
        await press(older);
        await expect(older).toBeDisabled();
        await page.clock.runFor(350);
        await expect(older).toBeEnabled();
        await expect(page.getByRole("listitem")).toHaveCount(count);
        expect(await topOf(row)).toBeCloseTo(before, 1);
        await expect(older).not.toBeInViewport();
        // With the keys, one also sees a ring around it, once one comes there.
        expect(await now(page)).toMatchObject({ on: "Older messages", hasRing: hand === "Enter" });
        // Nothing comes a moment later either.
        await page.clock.runFor(2500);
        expect(await topOf(row)).toBeCloseTo(before, 1);
      }
    });
  }
}

test("a talk with 600 messages lays out no more often than one with 300, also when older ones come in", async ({
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome counts layouts");
  const measure = async (count: number, more: number): Promise<readonly [number, number]> => {
    const page = await context.newPage();
    try {
      const layouts = await layoutsOf(page, browserName);
      await page.goto(`/talk/index.html?shipped&every=0&count=${count}`);
      await expect(page.locator("canvas")).toBeVisible();
      await drawn(page);
      const start = await layouts();
      await messages(page).evaluate((view) => {
        view.scrollTop = -view.scrollHeight;
      });
      await drawn(page);
      const before = await layouts();
      const added = Array.from({ length: more }, (_, k) => messageOf(1 - more + k));
      await page.evaluate((older) => {
        (window as unknown as Talk).set(({ messages: all }) => ({
          messages: [...older, ...all],
        }));
      }, added);
      await expect(page.getByRole("listitem")).toHaveCount(count + more);
      await drawn(page);
      return [start, (await layouts()) - before];
    } finally {
      await page.close();
    }
  };
  const [start300, older50] = await measure(300, 50);
  const [start600, older100] = await measure(600, 100);
  expect(start300).toBeGreaterThan(0);
  expect(start600).toBe(start300);
  expect(older50).toBeGreaterThan(0);
  expect(older100).toBe(older50);
});
