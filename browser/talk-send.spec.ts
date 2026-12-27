// One message after another: whoever sends one goes on in the same field, with whatever they press.
import { expect, type Locator, type Page, test } from "playwright/test";
import { button, draft, messages } from "./talk";

const WINDOW = { width: 390, height: 700 };
test.use({ viewport: WINDOW, hasTouch: true });

/** The page, with a server that takes so many milliseconds for each message. */
async function openWith(page: Page, after: number): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.clock.install();
  await page.goto(`/talk/index.html?every=0&after=${after}`);
  await expect(page.locator("canvas")).toBeVisible();
  // From here on, time only goes by when a test says so. On a busy machine, 300 milliseconds can be more than two seconds.
  await page.clock.pauseAt(Date.now() + 60_000);
}
/** The server has kept this one. */
async function expectSent(page: Page, says: string, after: number): Promise<void> {
  await page.clock.runFor(after + 50);
  const last = messages(page).getByRole("listitem").last();
  await expect(last).toHaveText(says, { useInnerText: true });
  // They can write the next one, and nobody has pressed anything to get back there.
  await expect(draft(page)).toHaveValue("");
  await expect(draft(page)).toBeFocused();
}
/** Counts how often the field loses the focus from now on. A phone would close its keys each time. */
const watch = (page: Page): Promise<void> =>
  draft(page).evaluate((field) => {
    Object.assign(window, { losses: 0 });
    field.addEventListener("focusout", () => {
      (window as unknown as { losses: number }).losses += 1;
    });
  });
const losses = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { losses: number }).losses);

/** How somebody presses "Send", from the field. */
const SENDS: Readonly<Record<string, (page: Page, send: Locator) => Promise<void>>> = {
  "the mouse": (_, send) => send.click(),
  "a finger": (_, send) => send.tap(),
  "Tab and Enter": async (page) => {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
  },
};
for (const [hand, press] of Object.entries(SENDS)) {
  for (const after of [0, 300]) {
    test(`three messages with ${hand}, each kept after ${after} ms`, async ({ page }) => {
      await openWith(page, after);
      await draft(page).click();
      await watch(page);
      for (const says of ["One", "Two\nin two lines", "Three"]) {
        for (const [k, line] of says.split("\n").entries()) {
          await page.keyboard.press(k > 0 ? "Shift+Enter" : "End");
          await page.keyboard.type(line);
        }
        await press(page, button(page, "Send"));
        await expectSent(page, says, after);
      }
      if (hand === "a finger") {
        expect(await losses(page)).toBe(0);
      }
    });
  }
}

for (const after of [0, 300]) {
  test(`a word that isn't finished yet goes along, kept after ${after} ms`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Only Chrome lets a test do that");
    await openWith(page, after);
    await draft(page).tap();
    const keys = await page.context().newCDPSession(page);
    for (const says of ["Hello", "See you there", "Bye"]) {
      // The keys of a phone put every word together like this, and "Send" comes right in the middle of it.
      for (const text of [says.slice(0, 2), says]) {
        const end = text.length;
        await keys.send("Input.imeSetComposition", {
          text,
          selectionStart: end,
          selectionEnd: end,
        });
      }
      await expect(draft(page)).toHaveValue(says);
      await button(page, "Send").tap();
      // Nothing of it stays in front of the next one.
      await expectSent(page, says, after);
    }
  });
}
