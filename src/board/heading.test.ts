import { expect, it } from "vitest";
import { anyBoard, type Board, written } from "#board/boards";
import { type Heading, Headings, NAME, WORDS, type Written } from "#board/heading";
import { common, end, type Rect } from "#board/rect";
import { Dice } from "#board/robot";

const headingsAt = (
  words: readonly Written[],
  pages: readonly Rect[],
  zoom: number,
): readonly Heading[] => new Headings(words, pages).at(zoom);
const page = (x: number, y: number, wide = 1280, high = 800): Rect => ({ x, y, wide, high });
/** How large its letters are on the screen. */
const sizeOf = ({ by }: Heading, zoom: number): number => WORDS.size * by * zoom;
const only = (all: readonly Heading[]): Heading => all[0] as Heading;

/** From real size to as far away as one gets, in so many steps that are equally large. */
const zooms = (steps: number): readonly number[] =>
  Array.from({ length: steps }, (_, k) => 0.02 ** (k / (steps - 1)));

const boards = (): readonly Board[] => {
  const dice = new Dice(22);
  return Array.from({ length: 500 }, () => anyBoard(dice));
};
/** They lie on each other by more than a computer is off when it counts. */
const isOn = (one: Rect, two: Rect): boolean => common(one, two) > 0.01;

it("covers no page and no other sentence, on 500 boards from 40 zooms each", () => {
  const wrong: unknown[] = [];
  let count = 0;
  for (const { pages, words } of boards()) {
    const headings = new Headings(words, pages);
    for (const zoom of zooms(40)) {
      const all = headings.at(zoom);
      for (const [k, { rect, by, lines }] of all.entries()) {
        const own = words[k] as Written;
        const covered = pages.filter((one) => isOn(rect, one));
        // Two of them can stand on each other at their real size. Nobody pulls them apart.
        const others = all.filter((other, l) => {
          const isApart = !isOn(own.rect, (words[l] as Written).rect);
          return l !== k && isApart && isOn(rect, other.rect);
        });
        const isWhole = lines === (zoom < 0.45 ? 1 : own.lines.length);
        const isSized = Math.abs(rect.high - WORDS.line * lines * by) < 1e-6;
        if (covered.length + others.length > 0 || !isWhole || !isSized) {
          wrong.push({ zoom, own, rect, by, lines, covered, others });
        }
        count += 1;
      }
    }
  }
  expect(wrong).toEqual([]);
  expect(count).toBeGreaterThan(70_000);
});

it("neither jumps nor goes to another corner while somebody zooms", () => {
  /** Smaller steps than any hand makes. */
  const STEP = 0.995;
  const wrong: unknown[] = [];
  let count = 0;
  for (const { pages, words } of boards().slice(0, 60)) {
    const headings = new Headings(words, pages);
    let before = headings.at(1);
    for (let zoom = STEP; zoom > 0.02; zoom *= STEP) {
      const next = headings.at(zoom);
      // Where all others lines go but the first one, their neighbors get some room as well.
      const isThere = zoom < 0.45 && zoom / STEP > 0.45;
      for (const [k, { rect, by, lines }] of next.entries()) {
        const [was, { rect: own }] = [before[k] as Heading, words[k] as Written];
        // One of its two sides stays exactly where it is.
        const aside = Math.min(Math.abs(rect.x - own.x), Math.abs(end(rect, 0) - end(own, 0)));
        const moved = [rect.y - was.rect.y, end(rect, 1) - end(was.rect, 1)].map(Math.abs);
        // What stays as large on the screen gets half a percent larger on the board. Nothing does much more.
        const isFar = Math.max(...moved) > 0.15 / zoom + rect.high * 0.0055;
        if (aside > 1e-6 || (!isThere && (isFar || lines !== was.lines))) {
          wrong.push({ zoom, own, was, rect, by, lines });
        }
        count += by > 1 ? 1 : 0;
      }
      before = next;
    }
  }
  expect(wrong).toEqual([]);
  expect(count).toBeGreaterThan(50_000);
});

it("grows to the left and down when it stands at the left of a row", () => {
  const words = [written("1 The way in\nLanding, signing in", [-460, 0])];
  const pages = [page(0, 0), page(1340, 0, 390, 844), page(0, 1100)];
  const [real] = words;
  const right = end((real as Written).rect, 0);
  for (const zoom of [0.3, 0.139, 0.04]) {
    const one = only(headingsAt(words, pages, zoom));
    expect(sizeOf(one, zoom)).toBeCloseTo(15, 6);
    expect(one.lines).toBe(1);
    expect(one.rect.y).toBe(0);
    expect(end(one.rect, 0)).toBeCloseTo(right, 6);
  }
  // Nearer, all of its lines are there again, and at last it's as large as it is.
  const near = only(headingsAt(words, pages, 0.5));
  expect([near.lines, sizeOf(near, 0.5)]).toEqual([2, expect.closeTo(15, 6)]);
  expect(only(headingsAt(words, pages, 0.8))).toEqual({ rect: real?.rect, by: 1, lines: 2 });
});

it("grows up and to the right above a page, and leaves the name of that page its room", () => {
  const words = [written("Chats", [0, -70])];
  const rows = [page(0, 0), page(1340, 0, 390, 844)];
  for (const zoom of [0.6, 0.3, 0.139, 0.04]) {
    const { rect, by } = only(headingsAt(words, rows, zoom));
    expect(sizeOf({ rect, by, lines: 1 }, zoom)).toBeCloseTo(15, 6);
    expect(rect.x).toBe(0);
    expect(-end(rect, 1) * zoom).toBeCloseTo(NAME, 6);
  }
  // With another row right above it, there isn't room for both. So it takes that of the name, and then it's as
  // large as fits.
  const above = page(0, -1000);
  const tight = [above, ...rows];
  const at = (zoom: number): Heading => only(headingsAt(words, tight, zoom));
  expect(-end(at(0.3).rect, 1) * 0.3).toBeCloseTo(NAME, 6);
  expect(-end(at(0.2).rect, 1) * 0.2).toBeLessThan(NAME);
  expect(sizeOf(at(0.2), 0.2)).toBeCloseTo(15, 6);
  expect(at(0.05).rect.y).toBeCloseTo(end(above, 1) + 12, 6);
  expect(sizeOf(at(0.05), 0.05)).toBeLessThan(15);
});

it("ends above the name of the next page when it stands below one", () => {
  const words = [written("Ask before deleting?", [0, 840])];
  const pages = [page(0, 0), page(0, 1200)];
  for (const zoom of zooms(60)) {
    const { rect } = only(headingsAt(words, pages, zoom));
    expect(rect.y).toBe(840);
    expect(rect.high === 0 || (1200 - end(rect, 1)) * zoom > NAME - 0.001).toBe(true);
  }
  expect(sizeOf(only(headingsAt(words, pages, 0.2)), 0.2)).toBeCloseTo(15, 6);
});

it("stops when two of them would meet, and both are as large then", () => {
  const words = [written("One", [0, 0]), written("Two", [0, 90])];
  const [one, two] = headingsAt(words, [], 0.1) as readonly [Heading, Heading];
  expect([one.by, two.by]).toEqual([3, expect.closeTo(15 / 22 / 0.1, 6)]);
  expect(end(one.rect, 1)).toBeCloseTo(90, 6);
  // Several above one page make room for its name together.
  const above = [written("An app for my plants", [0, -110]), written("The first idea", [0, -70])];
  const [title, below] = headingsAt(above, [page(0, 0)], 0.3) as readonly [Heading, Heading];
  expect(-end(below.rect, 1) * 0.3).toBeCloseTo(NAME, 6);
  expect(below.rect.y - end(title.rect, 1)).toBeGreaterThanOrEqual(-0.001);
  expect(sizeOf(title, 0.3)).toBeCloseTo(15, 6);
});
