// The field below a chat gets higher with what somebody writes there, and the list above it lower. Nobody gets pushed by
// that: whoever is at the end stays there, and whoever reads further up sees the same. And nothing glides behind a new line.
// What happens to messages that are on their way already is in talk-glide.spec.ts.
import { expect, type Page, test } from "playwright/test";
import {
  always,
  draft,
  drawn,
  expectEnd,
  fromEnd,
  inPictures,
  keeps,
  messages,
  openTalk,
  scrollUp,
  type Talk,
  write,
} from "./talk";

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  // The engine and the browser agree on where everything is, all the time.
  page.on("console", (said) => expect.soft(said.text()).not.toContain("pixels apart"));
});
/** So high is a line, and so high a field with one. */
const [LINE, ONE] = [22, 44];
const highOf = async (page: Page): Promise<number> =>
  (await draft(page).boundingBox())?.height ?? 0;
/** As fast as it goes, like a key that somebody holds down. */
const press = async (page: Page, key: string, times = 1): Promise<void> => {
  await Promise.all(Array.from({ length: times }, () => page.keyboard.press(key)));
};
/** Begins so many new lines. */
async function newLines(page: Page, count = 1): Promise<void> {
  await page.keyboard.down("Shift");
  await press(page, "Enter", count);
  await page.keyboard.up("Shift");
}

always("whoever is at the end stays there while they write", async (page) => {
  await draft(page).click();
  const last = messages(page).locator(".r>*").last();
  const gapsIn = async (does: () => Promise<void>): Promise<readonly number[]> => {
    const pictures = await inPictures(page, [last, draft(page)], does);
    return pictures.map(([one, field]) => Math.round((field?.top ?? 0) - (one?.bottom ?? 0)));
  };
  const [gap = 0] = await gapsIn(() => page.keyboard.type("Hello"));
  for (const [does, lines] of [
    [() => newLines(page), 2],
    [() => newLines(page, 5), 5],
    [() => press(page, "Backspace", 4), 3],
    [() => press(page, "Backspace", 2), 1],
  ] as const) {
    // The last message moves along with the field, in the very same picture.
    expect(new Set(await gapsIn(does))).toEqual(new Set([gap]));
    expect(await highOf(page)).toBe(ONE + (lines - 1) * LINE);
  }
  await expectEnd(page);
});

always("whoever reads further up sees the same while they write", async (page) => {
  await scrollUp(page, 1000);
  await draft(page).focus();
  await keeps(page, () => page.keyboard.type("Hello"));
  await keeps(page, () => newLines(page));
  expect(await highOf(page)).toBe(ONE + LINE);
  await keeps(page, () => newLines(page, 3));
  expect(await highOf(page)).toBe(ONE + LINE * 4);
  await keeps(page, () => press(page, "Backspace", 4));
  expect(await highOf(page)).toBe(ONE);
  // Somebody else writes at the same moment.
  await keeps(page, () => Promise.all([write(page, "Me, too"), newLines(page, 2)]));
  // All of it goes at once, and then it comes back at once.
  await keeps(page, () => page.keyboard.press("ControlOrMeta+a"));
  await keeps(page, () => press(page, "Delete"));
  expect(await highOf(page)).toBe(ONE);
  await keeps(page, () => press(page, "ControlOrMeta+z"));
  expect(await highOf(page)).toBe(ONE + LINE * 2);
});

always("what one sends comes into sight, and the field has one line again", async (page) => {
  await scrollUp(page, 1000);
  await draft(page).focus();
  await page.keyboard.type("One");
  await newLines(page);
  await page.keyboard.type("Two");
  await page.keyboard.press("Enter");
  await expectEnd(page, "One\nTwo");
  await expect(draft(page)).toHaveValue("");
  await expect(draft(page)).toBeFocused();
  expect(await highOf(page)).toBe(ONE);
  // Whoever goes on writing at once stays there, too.
  await scrollUp(page, 1000);
  await page.keyboard.type("Three");
  await page.keyboard.press("Enter");
  await newLines(page, 2);
  await expectEnd(page, "Three");
  expect(await highOf(page)).toBe(ONE + LINE * 2);
});

/** Code writes this into the field. */
const set = (page: Page, words: string): Promise<void> =>
  page.evaluate((to) => (window as unknown as Talk).set(() => ({ draft: to })), words);
always("code can write into the field, and nobody gets pushed", async (page) => {
  await scrollUp(page, 1000);
  await keeps(page, () => set(page, "One\nTwo\nThree"));
  expect(await highOf(page)).toBe(ONE + LINE * 2);
  await keeps(page, () => set(page, ""));
  expect(await highOf(page)).toBe(ONE);
});

test("nobody gets pushed where a browser can't let a field grow by itself", async ({ page }) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS) as (...what: readonly string[]) => boolean;
    CSS.supports = (...what: readonly string[]) => what[0] !== "field-sizing" && supports(...what);
  });
  await openTalk(page);
  await page.addStyleTag({ content: ".qd textarea{field-sizing:fixed!important}" });
  await scrollUp(page, 1000);
  await draft(page).focus();
  for (const [does, lines] of [
    [() => newLines(page), 2],
    [() => newLines(page, 5), 5],
    [() => press(page, "Backspace", 6), 1],
  ] as const) {
    await keeps(page, does);
    expect(await highOf(page)).toBe(ONE + (lines - 1) * LINE);
  }
});

test("Page Up moves the list, unless the text itself is longer than the field", async ({
  page,
}) => {
  // Without that, a browser takes its time for it.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTalk(page, { isPlain: true });
  const rolled = (): Promise<number> => fromEnd(page);
  const cursor = (): Promise<number> =>
    draft(page).evaluate((one) => (one as HTMLTextAreaElement).selectionStart);
  await draft(page).click();
  for (const word of ["One", "Two", "Three"]) {
    await page.keyboard.type(word);
    await newLines(page);
  }
  await press(page, "ArrowUp");
  await press(page, "ArrowRight");
  await drawn(page);
  // Whoever only reads on for a moment goes on writing where they were.
  expect(await cursor()).toBe(9);
  await page.keyboard.press("PageUp");
  await expect.poll(rolled).toBeGreaterThan(400);
  expect(await cursor()).toBe(9);
  const before = await rolled();
  await page.keyboard.press("PageDown");
  await expect.poll(rolled).toBe(0);
  expect(await cursor()).toBe(9);
  await page.keyboard.press("PageUp");
  await expect.poll(rolled).toBe(before);
  // Now there are more lines than one sees.
  for (let line = 4; line < 12; line++) {
    await newLines(page);
    await page.keyboard.type(`Line ${line}`);
  }
  const far = await rolled();
  const top = (): Promise<number> => draft(page).evaluate(({ scrollTop }) => scrollTop);
  const [from, at] = [await top(), await cursor()];
  // The first one only goes to the first line that one sees.
  await press(page, "PageUp", 2);
  await expect.poll(top).toBeLessThan(from);
  expect(await cursor()).toBeLessThan(at);
  expect(await rolled()).toBe(far);
});
