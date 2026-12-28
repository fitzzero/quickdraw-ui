// What one reads never jumps, also when its row gets a line above it or loses one. Only the first of several messages from the
// same person says who that is. So when older ones of that person come in above, that line goes, and it comes back with them
// gone. Whoever reads doesn't see any word move by that, not even by a pixel.
import { expect, type Page, test } from "playwright/test";
import { open, set, TAKES, WINDOW } from "./glide";
import { photoOf } from "./pictures";
import { scrollThere } from "./talk";

test.use({ viewport: WINDOW });

const LONG = `begins here, ${"and it goes on and on ".repeat(120)}until there.`;
const notes = (who: string, from: number, count: number): readonly string[] =>
  Array.from({ length: count }, (_, k) => `${who}:Note ${from + k}`);

/** Where one sees the words of each row, by how they begin, from the upper edge of the window. */
const wordsIn = (page: Page): Promise<Readonly<Record<string, number>>> =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll(".r span:last-child")].flatMap((words) => {
      const { top, bottom } = words.getBoundingClientRect();
      const isSeen = bottom > 0 && top < innerHeight;
      return isSeen ? [[(words.textContent ?? "").slice(0, 12), top] as const] : [];
    });
    return Object.fromEntries(all);
  });
/** Scrolls the list so far from its beginning, and waits until the page has looked at that. */
async function scrollTo(page: Page, by: number): Promise<void> {
  const view = page.locator(".v");
  const start = await view.evaluate((one) => {
    const isFromEnd = getComputedStyle(one).flexDirection === "column-reverse";
    return isFromEnd ? one.clientHeight - one.scrollHeight : 0;
  });
  await scrollThere(view, start + by);
  await page.clock.runFor(500);
}
/** Does something. In each picture from then on, all from these words down is what it was, to the last pixel. */
async function keeps(page: Page, says: string, does: () => Promise<unknown>): Promise<void> {
  const before = await wordsIn(page);
  const from = Math.max(20, Math.ceil(before[says] ?? Number.NaN));
  // Without the edges of the rows, because the corners of this one are somewhere else now.
  const clip = { x: 36, y: from, width: 320, height: WINDOW.height - from };
  const looks = await photoOf(page, { clip });
  await does();
  for (let time = 0; time <= TAKES + 32; time += 32) {
    const now = await wordsIn(page);
    for (const [words, y] of Object.entries(before).filter(([, top]) => top >= from - 1)) {
      expect(Math.abs((now[words] ?? Number.NaN) - y), `${words} after ${time}`).toBeLessThan(0.6);
    }
    await page.clock.runFor(32);
    expect((await photoOf(page, { clip })).equals(looks), `the picture at ${time}`).toBe(true);
  }
}
for (const isPlain of [false, true]) {
  const always = (name: string, use: (page: Page) => Promise<void>): void =>
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await open(page, { page: "Named", rows: [] }, isPlain);
      await use(page);
    });

  always("older ones of the same person come in above, and no word moves", async (page) => {
    const [some, older] = [
      [...notes("Ada", 100, 3), ...notes("Ben", 200, 40)],
      notes("Ada", 80, 20),
    ];
    await set(page, { rows: some });
    for (const by of [0, 30]) {
      await scrollTo(page, by);
      await expect(page.getByText("Ada", { exact: true }).first()).toBeVisible();
      await keeps(page, "Note 100", () => set(page, { rows: [...older, ...some] }));
      // And back again. Then this one has to say once more who has written it.
      await keeps(page, "Note 100", () => set(page, { rows: some }));
    }
  });

  always("the same when the oldest one is higher than the window", async (page) => {
    const some = [`Ada:${LONG}`, ...notes("Ben", 200, 5)];
    await set(page, { rows: some });
    for (const by of [0, 200]) {
      await scrollTo(page, by);
      await keeps(page, "begins here,", () =>
        set(page, { rows: [...notes("Ada", 80, 20), ...some] }),
      );
      await keeps(page, "begins here,", () => set(page, { rows: some }));
    }
  });

  always("one goes, and the next one says who that was", async (page) => {
    const all = [...notes("Ada", 100, 10), ...notes("Ben", 200, 30)];
    await set(page, { page: "Feed", rows: all });
    // The first one from Ben is cut off at the edge, and the second one is the first that one sees as a whole.
    await scrollTo(page, 0);
    const { "Note 109": last = 0 } = await wordsIn(page);
    await scrollTo(page, last + 44);
    expect(await wordsIn(page)).toMatchObject({ "Note 200": expect.any(Number) });
    await keeps(page, "Note 201", () =>
      set(page, { rows: all.filter((one) => one !== "Ben:Note 200") }),
    );
    await keeps(page, "Note 201", () => set(page, { rows: all }));
  });
}
