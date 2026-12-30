// Whatever somebody does, and whatever others do meanwhile: the address, the page, the tab, the way back and what is live always belong
// together.
import { expect, test } from "playwright/test";
import type { Walker } from "./going-walk";
import { runApp } from "./run-app";

// Each in a page of its own: Safari lets nobody write into its history more than a hundred times in ten seconds.
for (const seed of [1, 2, 3, 4, 5, 6]) {
  test(`the address always belongs to the page that is there: walk ${seed}`, async ({ page }) => {
    const mistakes: string[] = [];
    page.on("pageerror", ({ message }) => mistakes.push(message));
    await runApp(page, "going-walk.ts", [600, 400], true);
    const wrong = await page.evaluate((from) => (window as unknown as Walker).walk(from, 15), seed);
    expect(wrong).toBe("");
    expect(mistakes.filter((one) => !one.includes("on purpose"))).toEqual([]);
  });
}
