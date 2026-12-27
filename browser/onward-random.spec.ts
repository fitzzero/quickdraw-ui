// Whatever somebody does, and whatever others do meanwhile: the focus is somewhere on the page, and one sees what has it.
import { expect, test } from "playwright/test";
import { WINDOW } from "./onward";
import type { Walker } from "./onward-walk";
import { runApp } from "./run-app";

test.use({ viewport: WINDOW });

for (const isPlain of [false, true]) {
  test(`nobody ever loses the focus (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
    page,
  }) => {
    // Each step of a person waits for a picture, and a machine without a graphics card takes its time for those.
    test.slow();
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await runApp(page, "onward-walk.ts", [WINDOW.width, WINDOW.height], isPlain);
    const wrong = await page.evaluate(() =>
      (window as unknown as Window & Walker).walk({ from: 1, to: 10, steps: 40 }),
    );
    expect(wrong).toEqual([]);
  });
}
