// Anything at all happens to a chat, 300 times: something comes, goes or grows at both ends and in between, while somebody
// scrolls and writes. Whatever they see stays where it is.
import { build } from "esbuild";
import { expect, test } from "playwright/test";
import { expectSame } from "./pictures";
import type { Shaking } from "./shake";
import { drawn, openTalk, type Talk } from "./talk";

const TIMES = 300;
for (const [seed, isPlain] of [
  [7, false],
  [8, true],
] as const) {
  test(`${TIMES} things happen, drawn by the ${isPlain ? "browser" : "engine"}`, async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 390, height: 844 });
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await openTalk(page, { isPlain });
    const { outputFiles } = await build({
      ...{ bundle: true, format: "iife", target: "es2022", write: false },
      entryPoints: ["browser/shake.ts"],
    });
    await page.addScriptTag({ content: outputFiles[0]?.text ?? "" });
    const { wrong, compared, atEnd, nearEnd } = await page.evaluate(
      ([times, from]) => (window as unknown as Shaking).shake(times, from),
      [TIMES, seed] as const,
    );
    expect(wrong).toEqual([]);
    expect(compared).toBeGreaterThan(TIMES / 2);
    expect(atEnd).toBeGreaterThan(TIMES / 10);
    expect(nearEnd).toBeGreaterThan(TIMES / 30);
    if (!isPlain) {
      // And the engine has drawn all of it where it is, as soon as everybody has arrived there.
      await page.waitForTimeout(300);
      await drawn(page, 3);
      const engine = await page.screenshot();
      await page.evaluate(() => (window as unknown as Talk).playing.setPlain(true));
      await expect(page.locator("canvas")).toBeHidden();
      await expectSame(page, test.info(), { html: await page.screenshot(), engine });
    }
  });
}
