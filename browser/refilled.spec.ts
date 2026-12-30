// Code changes what a table shows while its page is open: which rows there are, what they say, and how many columns they have.
import { expect, test } from "playwright/test";
import type { Refilled } from "../demo/tried/refilled";

interface Tried {
  readonly tried: { readonly refill: (seed: number, steps: number) => Promise<Refilled> };
}
/** Each test has tables of its own, and they run side by side. Every third one has a list of more rows than a page has at once. */
const [TESTS, SEEDS, STEPS] = [4, 10, 8];

for (let k = 0; k < TESTS; k++) {
  test(`after any change all rows of a table line up, and whoever reads one stays there: ${k + 1}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/tried/index.html?empty");
    const all: Refilled[] = [];
    for (let seed = 1 + k * SEEDS; seed <= (k + 1) * SEEDS; seed++) {
      all.push(
        await page.evaluate(
          ([one, steps]) => (window as unknown as Tried).tried.refill(one, steps),
          [seed, STEPS] as const,
        ),
      );
    }
    expect(all.flatMap(({ wrong }) => wrong).slice(0, 3)).toEqual([]);
    // If nobody had read anything, that would say nothing.
    expect(all.reduce((sum, { read }) => sum + read, 0)).toBeGreaterThan(SEEDS * 2);
  });
}
