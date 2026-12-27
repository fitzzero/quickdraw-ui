// The engine's picture of a chat lies exactly on the page that the browser draws, wherever somebody has scrolled to.
import { expect, test } from "playwright/test";
import { expectSame } from "./pictures";
import { drawn, messages, openTalk, rewrite, SAYS, scrollUp } from "./talk";

/** On a desk, the page takes a share of the window. So nothing in it begins on a whole pixel. */
const WINDOWS = [
  ["phone", 390, 844],
  ["desk", 900, 801],
] as const;
for (const [name, width, height] of WINDOWS) {
  test(`both draw a chat the same way, from its end to its beginning: ${name}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    const pictures = new Map<string, Buffer>();
    for (const isPlain of [false, true]) {
      await openTalk(page, { isPlain, count: 40 });
      await rewrite(page, SAYS);
      for (const by of [0, 777, 100_000]) {
        await scrollUp(page, by);
        await drawn(page);
        pictures.set(`${isPlain} ${by}`, await page.screenshot());
      }
      expect(await messages(page).evaluate((view) => view.scrollTop)).toBeLessThan(-1000);
    }
    for (const by of [0, 777, 100_000]) {
      const [engine, html] = [pictures.get(`false ${by}`), pictures.get(`true ${by}`)];
      await expectSame(page, info, { html: html as Buffer, engine: engine as Buffer });
    }
  });
}
