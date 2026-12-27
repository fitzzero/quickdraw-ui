// Words that are only an example, such as "Zora" in a list. Whoever draws sees them, and so does whoever looks at a page
// without code. In a page that runs nobody ever does, also not for a moment while the real words are on their way.
import { expect, type Page, test } from "playwright/test";
import { writeText } from "#bones/text";
import type { Setter, State } from "../demo/team/main";
import Team from "../demo/team/drawing";
import { Board, quiet } from "./board";

type Hatch = Window & { heard: Set<string>; set: Setter<State> };

/**
 * Hears every word that a picture is made of, and every one that comes into a page, from the very beginning. So nothing
 * is there too shortly for that.
 */
async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const heard = new Set<string>();
    Object.assign(window, { heard });
    const hear = (words: string): void => {
      words.split(/[^\p{L}]+/u).forEach((word) => heard.add(word));
    };
    for (const { prototype } of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) {
      const { fillText } = prototype;
      prototype.fillText = function (this: CanvasRenderingContext2D, ...of) {
        hear(of[0]);
        fillText.apply(this, of);
      };
    }
    // Names that only a screen reader says are words, too.
    new MutationObserver(() => hear(document.documentElement.outerHTML)).observe(document, {
      ...{ subtree: true, childList: true, characterData: true, attributes: true },
    });
  });
}
const heardOn = (page: Page, words: readonly string[]): Promise<readonly string[]> =>
  page.evaluate((all) => all.filter((word) => (window as unknown as Hatch).heard.has(word)), words);
const EXAMPLES = ["Attic", "Zora"];

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

for (const isPlain of [false, true]) {
  const who = isPlain ? "browser" : "engine";
  test(`nobody ever sees an example in a page that runs (drawn by the ${who})`, async ({
    page,
  }) => {
    await listen(page);
    await page.goto(`/team/index.html${isPlain ? "?plain" : ""}`);
    if (!isPlain) {
      await expect(page.locator("canvas")).toBeVisible();
    }
    await expect(page.getByText("Cleo", { exact: true })).toBeVisible();
    // The rows go, and a moment later others come, as from a server that takes its time.
    await page.evaluate(() => {
      const { set } = window as unknown as Hatch;
      const people = ["Ida", "Jonas"].map((id) => ({ id, group: "Cellar" }));
      set(() => ({ groups: [], said: "" }));
      setTimeout(() => set(() => ({ groups: [{ id: "Cellar", people }], said: "Here" })), 400);
    });
    await expect(page.getByText("Cleo", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Jonas", { exact: true })).toBeVisible();
    await expect(page.getByText("Here", { exact: true })).toBeVisible();
    const real = ["Kitchen", "Cleo", "Nothing", "Cellar", "Jonas", "Here"];
    expect(await heardOn(page, real)).toEqual(real);
    expect(await heardOn(page, EXAMPLES)).toEqual([]);
  });
}

test("on a board, one sees an example like any other words", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const pictureOf = async (text: string): Promise<Buffer> => {
    const board = await Board.with(page, text);
    await quiet(page);
    expect(board.errors).toEqual([]);
    return page.screenshot();
  };
  const text = writeText(Team);
  const picture = await pictureOf(text);
  expect(picture.equals(await pictureOf(text.replaceAll(", example", "")))).toBe(true);
  expect(picture.equals(await pictureOf(text.replace('"Zora", example', '"Zoran"')))).toBe(false);
});

test("a page of the lab without code shows the examples of its drawing", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/?still#${encodeURIComponent("your-chats/Your chats")}`);
  // The one in the middle. Beside it wait the next ones.
  const shown = page.locator(".slide:not([inert])");
  await expect(shown.getByText("5 members · Dec 26", { exact: true })).toHaveCount(3);
  await expect(shown.getByText("ben@example.com", { exact: true })).toBeVisible();
  await expect(shown.getByText("Chat title", { exact: true })).toHaveCount(0);
});
