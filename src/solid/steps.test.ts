// How far an element can be behind its thing. No browser is needed for that, and no picture.
import { expect, it } from "vitest";
import { drawing, row, screen, text } from "#draw/index";
import { layPage } from "#engine/fixture";
import type { Raised } from "#engine/flesh";
import { stanceOf } from "#solid/lean";
import type { Posed } from "#solid/raise";
import { inSteps } from "#solid/steps";

const Page = drawing({
  Home: screen({ List: row({ Chat: row.many.wide(400).high(60)({ About: text }) }) }),
});
const { part, find, rowsAt } = layPage(
  Page,
  "Home",
  { wide: 800, high: 600 },
  {
    values: { Chat: { items: [1, 2], row: (id: number) => `Chat ${id}`, shared: undefined } },
  },
);
const [first, second] = rowsAt(part, find("List").at + 1) as [typeof part, typeof part];
const SIZE = { wide: 400, high: 60, thick: 6, leans: 3 };
const goes = (
  of: typeof part,
  rises: number,
  mouse: readonly [number, number] = [0, 0],
): Posed => ({
  part: of,
  at: 0,
  come: [rises, SIZE.leans],
  pose: stanceOf({ ...SIZE, rises }, mouse).pose,
});

it("goes along in a few steps, and is there at the end", () => {
  const steps: Raised["step"][] = [];
  let before: readonly Raised[] = [];
  const see = (rises: number, isMoving: boolean): void => {
    before = inSteps([goes(first, rises)], before, isMoving);
    steps.push(before[0]?.step);
  };
  for (const rises of [0.5, 1, 1.9, 2.5, 3, 4, 4.9]) {
    see(rises, true);
  }
  see(5, false);
  // It's still at rest, then two pixels higher, and then almost there.
  expect(steps.map((step) => steps.indexOf(step))).toEqual([0, 0, 0, 3, 3, 3, 6, 6]);
  expect(steps[0]).toBeUndefined();
  // The last one was so near that nobody could tell. Half a pixel more, and it goes there.
  see(5.5, false);
  expect(steps.at(-1)?.there).toEqual(goes(first, 5.5).pose);
});

it("follows the corners, and those of each thing by itself", () => {
  const near = goes(first, 5, [-200, -30]);
  const before = inSteps([near, goes(second, 5)], [], false);
  expect(before.map(({ step }) => step?.there)).toEqual([near.pose, goes(second, 5).pose]);
  // The middle of the first one stays where it is, and its corners don't.
  const now = inSteps([goes(first, 5, [200, 30]), goes(second, 5)], before, false);
  expect(now[0]?.step?.there).toEqual(goes(first, 5, [200, 30]).pose);
  expect(now[1]?.step).toBe(before[1]?.step);
  // A mouse that only trembles moves nothing.
  const later = inSteps([goes(first, 5, [198, 30])], now, false);
  expect(later[0]?.step).toBe(now[0]?.step);
  expect(later[0]?.now).not.toEqual(now[0]?.now);
});
