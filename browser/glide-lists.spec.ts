// A row that goes from one list into another one in the same box is still the same row. A message that one sends stands in a
// list of its own until a server has it. So in each picture all of it is there, and the browser has it at the same place.
import { expect, test } from "playwright/test";
import type { Picture } from "./glide-app";
import { expectAgreed, open, pictures, set, TAKES, WINDOW } from "./glide";

test.use({ viewport: WINDOW });

const SAID: readonly string[] = Array.from({ length: 30 }, (_, k) => `Message ${k}`);
/** Nobody comes and nobody goes, and one sees all of each. */
function expectWhole(all: readonly Picture[], count: number): void {
  expect(all).toHaveLength(count);
  for (const picture of all) {
    expectAgreed(picture);
    expect(picture.drawn.every(({ much }) => much === 1)).toBe(true);
  }
}
const yOf = ({ twin }: Picture, says: string): number => twin[says]?.[1] ?? Number.NaN;

test("two messages wait for the server, and nobody moves when it has the first one", async ({
  page,
}) => {
  await open(page, { page: "Talk", rows: SAID, coming: ["Ada", "Ben"] });
  // Somebody writes on, so there is a picture of how it was.
  await set(page, { coming: ["Ada", "Ben", "Cleo"] });
  await page.clock.runFor(1000);
  const before = (await pictures(page)).at(-1);
  for (const has of [1, 2, 3]) {
    const names = ["Ada", "Ben", "Cleo"];
    await set(page, { rows: [...SAID, ...names.slice(0, has)], coming: names.slice(has) });
    await page.clock.runFor(1000);
    const all = await pictures(page);
    expectWhole(all, 1);
    expect(all[0]?.drawn).toEqual(before?.drawn);
    expect(all[0]?.twin).toEqual(before?.twin);
  }
});

test("the server has the second one first, and the two change places", async ({ page }) => {
  await open(page, { page: "Talk", rows: SAID, coming: ["Ada", "Ben"] });
  const [ada, ben] = await Promise.all(
    ["Ada", "Ben"].map(async (says) => (await page.getByText(says).boundingBox())?.y ?? 0),
  );
  const [from = 0, to = 0] = [ben, ada];
  expect(from).toBeGreaterThan(to + 10);
  await set(page, { rows: [...SAID, "Ben"], coming: ["Ada"] });
  await page.clock.runFor(1000);
  const all = await pictures(page);
  expectWhole(all, Math.ceil(TAKES / 16) + 1);
  const [ways, others] = ["Ben", "Ada"].map((says) => all.map((one) => yOf(one, says)));
  expect([ways?.[0], ways?.at(-1)]).toEqual([from, to]);
  expect([others?.[0], others?.at(-1)]).toEqual([to, from]);
  // It goes all the way in small steps, and over the others.
  expect(ways).toEqual([...(ways ?? [])].sort((one, other) => other - one));
  expect(new Set(ways).size).toBeGreaterThan(8);
  for (const picture of all.slice(1, -1)) {
    expect(picture.drawn.at(-1)?.y).toBe(yOf(picture, "Ben"));
  }
  // All others are where they were, all the time.
  for (const says of SAID.slice(-5)) {
    expect(new Set(all.map((one) => yOf(one, says))).size, says).toBe(1);
  }
});

test("a message comes in, and right in the middle of that the server has it", async ({ page }) => {
  await open(page, { page: "Talk", rows: SAID });
  const film = async (answers: number): Promise<readonly Picture[]> => {
    await set(page, { rows: SAID, coming: [] });
    await page.clock.runFor(1000);
    await pictures(page);
    await set(page, { coming: ["Ada"] });
    await page.clock.runFor(answers);
    if (answers > 0) {
      await set(page, { rows: [...SAID, "Ada"], coming: [] });
    }
    await page.clock.runFor(1000);
    return pictures(page);
  };
  const [alone, answered] = [await film(0), await film(96)];
  // The same pictures one after the other. Whether one more comes with the answer itself is the same to everybody.
  const looks = (all: readonly Picture[]): readonly string[] => [
    ...new Set(all.map(({ drawn }) => JSON.stringify(drawn))),
  ];
  expect(looks(answered)).toEqual(looks(alone));
  expect(looks(alone).length).toBeGreaterThan(10);
});
