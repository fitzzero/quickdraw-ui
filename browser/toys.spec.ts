// The toys in demo/toys: a dog that turns, and a caterpillar that crawls over one toy and below the next one, wherever somebody
// has scrolled. What lies on top of the whole page lets every press through.
import { expect, type Page, test } from "playwright/test";
import type { Hatch } from "../demo/toys/main";
import { setLetters, USUAL } from "./letter-size";
import { photoOf } from "./pictures";
import { quiet, wheel } from "./waits";

type Shown = Window & { hatch: Hatch };
const SIZE = { width: 390, height: 844 };
test.use({ viewport: SIZE });

async function open(page: Page, query: string): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  // While somebody develops, the page says itself what is wrong with it.
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^Toy box/));
  await page.goto(`/toys/${query}`);
  await expect(page.getByRole("heading", { name: "Toy box" })).toBeVisible();
  await quiet(page);
}
/** Which points of the caterpillar one sees, and which of them lie on a toy that it's below, or over. */
async function look(page: Page) {
  const { points } = await page.evaluate(() => (window as unknown as Shown).hatch.crawler());
  const toys = await page
    .locator(".r>*")
    .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().toJSON() as DOMRect));
  // Its head has another color, and behind that one can see its eyes.
  const body = points.slice(0, -4);
  const photo = await photoOf(page);
  const seen = await page.evaluate(
    async ([png, all, wide]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [image.width, image.height];
      const pen = canvas.getContext("2d");
      pen?.drawImage(image, 0, 0);
      return all.map(([x, y]) => {
        const scale = image.width / wide;
        const at = [x, y].map((one) => Math.floor(one * scale)) as [number, number];
        const [red = 0, green = 0, blue = 0] = pen?.getImageData(...at, 1, 1).data ?? [];
        return green > red + 12 && green > blue + 40;
      });
    },
    [photo.toString("base64"), body, SIZE.width] as const,
  );
  /** Nothing hides it from here on by more than how thick it is. */
  const on = ([, y = 0]: readonly number[]): number =>
    toys.findIndex(({ top, bottom }) => y > top + 1 && y < bottom - 1);
  return body.map((point, k) => ({ toy: on(point), isSeen: seen[k] }));
}

for (const [light, query, larger] of [
  ["light", "?still", 1],
  ["dark", "?still", 1],
  ["light", "?still&plain", 1],
  ["light", "?still", 2],
] as const) {
  test(`a caterpillar is over one toy and below the next one, at ${light} with ${query} and letters ${larger}x`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: light, reducedMotion: "reduce" });
    // With larger letters, all of it is higher, and the same toys have to be in sight.
    await page.setViewportSize({ ...SIZE, height: SIZE.height * larger });
    await open(page, query);
    if (larger > 1) {
      const toy = page.locator(".r>*").first();
      const highOf = (): Promise<number> => toy.evaluate(({ clientHeight }) => clientHeight);
      const before = await highOf();
      await setLetters(page, USUAL * larger);
      await expect.poll(highOf).toBeGreaterThan(before);
      await quiet(page);
    }
    for (const by of [0, 130]) {
      if (by > 0) {
        await page.mouse.move(100, 600);
        await wheel(page, 0, by);
        await quiet(page);
      }
      const all = await look(page);
      // Every other one hides it, and it lies over all others. With larger letters, those are others than before.
      const [below, over] = [1, 0].map((odd) =>
        all.filter(({ toy }) => toy >= 0 && toy % 2 === odd),
      );
      expect(Math.min(below?.length ?? 0, over?.length ?? 0)).toBeGreaterThan(5);
      expect(below?.map(({ isSeen }) => isSeen)).not.toContain(true);
      expect(over?.map(({ isSeen }) => isSeen)).not.toContain(false);
    }
    // It lies on the whole page, and everybody can press what is below.
    await page.getByRole("button", { name: "Take one" }).nth(2).click();
    await expect(page.getByText("1 taken")).toBeVisible();
  });
}

test("a dog turns by itself, and stands still for whoever wants that", async ({ page }) => {
  await page.clock.install();
  await page.goto("/toys/");
  await page.clock.runFor(500);
  const dog = page.getByRole("img", { name: "A dog of sticks and balls" });
  await expect(dog).toBeVisible();
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const { x = 0, y = 0, width = 0, height = 0 } = (await dog.boundingBox()) ?? {};
  const clip = { x, y, width, height };
  const first = await photoOf(page, { clip });
  await page.clock.runFor(1500);
  expect((await photoOf(page, { clip })).equals(first)).toBe(false);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/toys/");
  await page.clock.runFor(500);
  const still = await photoOf(page, { clip });
  await page.clock.runFor(1500);
  expect((await photoOf(page, { clip })).equals(still)).toBe(true);
});
