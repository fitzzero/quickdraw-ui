// A row that goes from one list into another one in the same box is still the same row. A message that one sends stands in a
// list of its own until a server has it. So in each picture all of it is there, and the browser has it at the same place.
import { expect, test } from "playwright/test";
import type { Picture } from "./glide-app";
import {
  expectAgreed,
  open,
  pictures,
  PITCH,
  pressed,
  rowOf,
  set,
  TAKES,
  topOf,
  WINDOW,
} from "./glide";
import { photoOf } from "./pictures";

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
  await open(page, { page: "Talk", rows: SAID, others: ["Ada", "Ben"] });
  // Somebody writes on, so there is a picture of how it was.
  await set(page, { others: ["Ada", "Ben", "Cleo"] });
  await page.clock.runFor(1000);
  const before = (await pictures(page)).at(-1);
  for (const has of [1, 2, 3]) {
    const names = ["Ada", "Ben", "Cleo"];
    await set(page, { rows: [...SAID, ...names.slice(0, has)], others: names.slice(has) });
    await page.clock.runFor(1000);
    const all = await pictures(page);
    expectWhole(all, 1);
    expect(all[0]?.drawn).toEqual(before?.drawn);
    expect(all[0]?.twin).toEqual(before?.twin);
  }
});

test("the server has the second one first, and the two change places", async ({ page }) => {
  await open(page, { page: "Talk", rows: SAID, others: ["Ada", "Ben"] });
  const [ada, ben] = await Promise.all(
    ["Ada", "Ben"].map(async (says) => (await page.getByText(says).boundingBox())?.y ?? 0),
  );
  const [from = 0, to = 0] = [ben, ada];
  expect(from).toBeGreaterThan(to + 10);
  await set(page, { rows: [...SAID, "Ben"], others: ["Ada"] });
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
    await set(page, { rows: SAID, others: [] });
    await page.clock.runFor(1000);
    await pictures(page);
    await set(page, { others: ["Ada"] });
    await page.clock.runFor(answers);
    if (answers > 0) {
      await set(page, { rows: [...SAID, "Ada"], others: [] });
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

test("a row goes into the other list and back, and on its way it lies over all others", async ({
  page,
}) => {
  const [rows, others] = [
    ["Ada", "Ben", "Cleo"],
    ["Dan", "Ella", "Finn"],
  ];
  await open(page, { page: "Both", rows, others });
  const places = await Promise.all([...rows, ...others].map((name) => topOf(page, name)));
  // Its corners are round, and there one sees what lies behind it.
  const lookAt = (y: number): Promise<Buffer> =>
    photoOf(page, { clip: { x: 34, y: y + 6, width: 320, height: 38 } });
  const looks = await lookAt(places[0] ?? 0);
  /** Halfway, one sees all of Ada, and a press belongs to her, also at both of her edges. */
  const isOver = async (from: number, to: number): Promise<void> => {
    await pictures(page);
    expect(await topOf(page, "Ada")).toBe(from);
    const crossed: string[] = [];
    for (let time = 0; time < TAKES; time += 16) {
      await page.clock.runFor(16);
      const y = await topOf(page, "Ada");
      // For a moment, Firefox can go on showing the picture before. Time stands still here, so a wrong one would stay wrong.
      await expect
        .poll(async () => (await lookAt(y)).equals(looks), `${time} ms after ${from}`)
        .toBe(true);
      for (const at of [y + 3, y + 46]) {
        await page.mouse.click(200, at);
        crossed.push(...(await pressed(page)));
      }
      await page.mouse.move(5, 5);
    }
    expect(new Set(crossed)).toEqual(new Set(["Ada"]));
    expect(crossed).toHaveLength((TAKES / 16) * 2);
    await page.clock.runFor(1000);
    expect(await topOf(page, "Ada")).toBe(to);
    for (const picture of await pictures(page)) {
      expectAgreed(picture);
      expect(picture.drawn.every(({ much }) => much === 1)).toBe(true);
    }
    // Nothing is left of it in the HTML.
    expect(await page.locator('[style*="z-index"],.r>[style*="translate"]').count()).toBe(0);
  };
  const [top = 0, last = 0] = [places[0], places.at(-1)];
  // The heading and three rows go up by one, and Ada goes past all of them.
  await set(page, { rows: rows.slice(1), others: [...others, "Ada"] });
  await isOver(top, last);
  expect(await topOf(page, "Finn")).toBe(last - PITCH);
  // Back again, she goes into the list that comes first.
  await set(page, { rows, others });
  await isOver(last, top);
  await expect(rowOf(page, "Finn")).toBeVisible();
});
