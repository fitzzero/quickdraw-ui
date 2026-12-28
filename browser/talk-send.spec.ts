// One message after another: whoever sends one goes on in the same field, with whatever they press.
import { expect, type Locator, type Page, test } from "playwright/test";
import { photoOf } from "./pictures";
import { button, draft, messages } from "./talk";

const WINDOW = { width: 390, height: 700 };
/** From one picture to the next, in milliseconds. */
const FRAME = 16;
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
/** It's there at once, and later the server has kept it. */
async function expectSent(page: Page, says: string, after: number): Promise<void> {
  const last = messages(page).getByRole("listitem").last();
  await expect(last).toHaveText(`${says}\nSending…`, { useInnerText: true });
  await page.clock.runFor(after + 50);
  await expect(last).toHaveText(`${says}\nSent`, { useInnerText: true });
  // They can write the next one, and nobody has pressed anything to get back there.
  await expect(draft(page)).toHaveValue("");
  await expect(draft(page)).toBeFocused();
}
/** Writes that at the end of the field, with a new line for each of its own. */
async function type(page: Page, says: string): Promise<void> {
  for (const [k, line] of says.split("\n").entries()) {
    await page.keyboard.press(k > 0 ? "Shift+Enter" : "End");
    await page.keyboard.type(line);
  }
}
const SAYS = ["One", "Two\nin two lines", "Three"];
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
      for (const says of SAYS) {
        await type(page, says);
        await press(page, button(page, "Send"));
        await expectSent(page, says, after);
      }
      if (hand === "a finger") {
        expect(await losses(page)).toBe(0);
      }
    });
  }
}

test("three messages with a finger, one right after the other, and an answer only changes the sign below", async ({
  page,
}) => {
  await openWith(page, 400);
  await draft(page).tap();
  await watch(page);
  for (const says of SAYS) {
    await type(page, says);
    await button(page, "Send").tap();
    // An answer that comes right with a picture is only in the next one. With two of them in between, no two answers meet.
    await page.clock.runFor(FRAME * 2);
  }
  // All of them have come in, and the server has none of them so far.
  await page.clock.runFor(290);
  const rows = messages(page).getByRole("listitem");
  /** What the last three say below their words, and where each of them stands. */
  const signs = async (): Promise<readonly string[]> =>
    (await rows.allInnerTexts()).slice(-3).map((says) => says.split("\n").at(-1) ?? "");
  const places = (): Promise<readonly DOMRect[]> =>
    rows.evaluateAll((all) =>
      all.slice(-3).map((one) => one.getBoundingClientRect().toJSON() as DOMRect),
    );
  expect(await signs()).toEqual(["Sending…", "Sending…", "Sending…"]);
  // All that isn't one of these lines, from the top of the window to its end: also the field, and the button.
  const lines = await messages(page)
    .getByText("Sending…")
    .evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
  const edges = [0, ...lines.flatMap(({ top, bottom }) => [top, bottom]), WINDOW.height];
  const look = async (): Promise<readonly string[]> => {
    const all: string[] = [];
    for (let k = 0; k < edges.length; k += 2) {
      const [y, end] = [Math.ceil(edges[k] ?? 0), Math.floor(edges[k + 1] ?? 0)];
      const clip = { x: 0, y, width: WINDOW.width, height: end - y };
      all.push((await photoOf(page, { clip })).toString("base64"));
    }
    return all;
  };
  const [before, looks] = [await places(), await look()];
  expect(looks).toHaveLength(4);
  const seen: string[] = [];
  // Its three answers come within these seven pictures. Whatever glides after that would take 240 milliseconds.
  for (const time of [...Array.from({ length: 7 }, () => FRAME), 60, 120, 120]) {
    await page.clock.runFor(time);
    seen.push((await signs()).join(" "));
    expect(await places()).toEqual(before);
    expect(await look()).toEqual(looks);
    await expect(draft(page)).toBeFocused();
  }
  // In how many of them there is no answer yet, that depends on the millisecond at which the clock has stopped.
  expect([...new Set(seen)].filter((all) => all.includes("Sent"))).toEqual([
    "Sent Sending… Sending…",
    "Sent Sent Sending…",
    "Sent Sent Sent",
  ]);
  expect(await losses(page)).toBe(0);
});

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
