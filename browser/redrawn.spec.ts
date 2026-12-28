// Somebody changes a drawing while a page of it is open. Whatever is still there has to stay as it is, with what one does
// with it at that moment.
import { expect, test } from "playwright/test";
import type { Redrawn } from "../demo/tried/redrawn";

interface Tried {
  readonly tried: { readonly redraw: (seed: number, steps: number) => Redrawn };
}
/** Each test has drawings of its own, and they run side by side. */
const [TESTS, SEEDS, STEPS] = [4, 25, 25];

for (let k = 0; k < TESTS; k++) {
  test(`after any change a page is what a new one would be, and its boxes keep their elements: ${k + 1}`, async ({
    page,
  }) => {
    await page.goto("/tried/index.html?empty");
    const all = await page.evaluate(
      ([from, seeds, steps]) => {
        const { tried } = window as unknown as Tried;
        return Array.from({ length: seeds }, (_, seed) => tried.redraw(from + seed, steps));
      },
      [1 + k * SEEDS, SEEDS, STEPS] as const,
    );
    expect(all.flatMap(({ wrong }) => wrong).slice(0, 3)).toEqual([]);
    const sum = (of: (one: Redrawn) => number): number =>
      all.reduce((total, one) => total + of(one), 0);
    // If nothing could be done to them, that would say nothing.
    expect(sum(({ changes }) => changes)).toBeGreaterThan(SEEDS * 10);
    expect(sum(({ stayed }) => stayed)).toBeGreaterThan(SEEDS * 100);
  });
}
