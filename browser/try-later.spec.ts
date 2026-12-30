// What a board only loads when it's at rest: all that somebody needs who tries a page. A bundler can make scripts of their own out of
// it, and the line can be gone before they come.
import { expect, type Page, test } from "playwright/test";
import { Trying, WINDOWS } from "./trying";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: WINDOWS.desk });

interface Line {
  /** So often a page has asked for it. */
  asked: number;
  isGone: boolean;
}
/** One of the board's files comes with a script of its own, as with a bundler that splits. */
async function apart(page: Page, name: "engine" | "try"): Promise<Line> {
  const line: Line = { asked: 0, isGone: false };
  await page.route(`**/${name}-chunk.js`, (route) => {
    line.asked += 1;
    return line.isGone
      ? route.abort()
      : route.fulfill({ contentType: "text/javascript", body: "export {};" });
  });
  await page.route("**/board/main.js", async (route) => {
    const response = await route.fetch();
    const then = `.then(() => (init_${name}(), ${name}_exports))`;
    const body = (await response.text()).replaceAll(
      `Promise.resolve()${then}`,
      `import("/${name}-chunk.js")${then}`,
    );
    await route.fulfill({ response, body });
  });
  return line;
}
test("the board loads the trial's files at rest, and asks for a reload when they're gone", async ({
  page,
}) => {
  const line = await apart(page, "try");
  const trying = await Trying.board(page);
  await expect.poll(() => line.asked).toBe(1);
  line.isGone = true;
  await trying.board.reload();
  await expect.poll(() => line.asked).toBe(2);
  await trying.board.choose("Try");
  await trying.board.press(await trying.board.spot("Shop"));
  await expect(page.getByText("That didn't load. Load this page again.")).toBeVisible();
});
test("what draws that page is there by then as well, and without it, one uses the page all the same", async ({
  page,
}) => {
  const line = await apart(page, "engine");
  const canvas = page.locator(".over canvas");
  const trying = await Trying.board(page);
  await expect.poll(() => line.asked).toBe(1);
  // From here on, nobody needs the line for it.
  line.isGone = true;
  await trying.start();
  await expect(canvas).toBeVisible();
  expect(line.asked).toBe(1);
  await trying.board.reload();
  await trying.start();
  await trying.button("Bag").click();
  await expect(trying.button("Pay")).toBeVisible();
  await expect(canvas).toBeHidden();
});
