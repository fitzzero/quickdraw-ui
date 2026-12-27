// On random boards: a bubble covers nothing where there is a free place, no other free place is much nearer, and it
// stays where it is while people draw somewhere else.
import { expect, it } from "vitest";
import { layFirst, pageOf } from "#board/fixture";
import { pictureOf } from "#board/lay";
import { common, end, type Point, type Rect } from "#board/rect";
import { Dice, tidyPage, treeOf } from "#board/robot";
import { type Around, spotFor, thingsOn } from "#board/spot";

const BOARDS = 500;
const WINDOW: Rect = { x: 8, y: 54, wide: 1264, high: 660 };
/** So many pixels lie between two places that a test tries. */
const STEP = 20;

const at = ([x, y]: Point, size: Pick<Rect, "wide" | "high">): Rect => ({ x, y, ...size });
const covers = (one: Rect, all: readonly Rect[]): boolean =>
  all.some((other) => common(one, other) > 0);
/** How far something sticks out of the window. */
const outOf = (one: Rect, room: Rect): number =>
  Math.max(
    ...[room.x - one.x, room.y - one.y],
    ...[end(one, 0) - end(room, 0), end(one, 1) - end(room, 1)],
  );
/** How far apart two rectangles are. */
const between = (one: Rect, two: Rect): number =>
  Math.hypot(
    Math.max(0, two.x - end(one, 0), one.x - end(two, 0)),
    Math.max(0, two.y - end(one, 1), one.y - end(two, 1)),
  );

interface Board extends Around {
  readonly size: Pick<Rect, "wide" | "high">;
  /** The boxes that somebody could ask about. */
  readonly boxes: readonly Rect[];
}
/** One to four pages with everything that is on them, in a large window or in a small one that they can fill. */
function boardOf(seed: number): Board {
  const dice = new Dice(seed);
  const isSmall = dice.next() < 0.3;
  const room = isSmall ? { ...WINDOW, wide: 420, high: 300 } : WINDOW;
  const zoom = isSmall ? dice.from(1, 1.6) : dice.from(0.3, 1.1);
  const pages: Rect[] = [];
  const taken: Rect[] = [];
  const inWindow = ({ x, y, wide, high }: Rect, [left, top]: Point): Rect => ({
    ...{ x: left + x * zoom, y: top + y * zoom, wide: wide * zoom, high: high * zoom },
  });
  let left = isSmall ? dice.from(-80, 10) : dice.from(-200, 500);
  for (let k = 0; k <= dice.below(4); k++) {
    const laid = layFirst(treeOf(tidyPage(seed * 7 + k)));
    const corner: Point = [left, isSmall ? dice.from(-60, 60) : dice.from(-100, 260)];
    pages.push(inWindow(pictureOf(laid, 0), corner));
    for (const one of thingsOn(laid)) {
      taken.push(inWindow(one, corner));
    }
    left += (laid.part.w[0] ?? 0) * zoom + dice.from(30, 400) * zoom;
  }
  const size = { wide: dice.from(120, 280), high: dice.from(50, 180) };
  return { room, pages, taken, size, boxes: taken };
}
const grown = (list: readonly Rect[], by: number): readonly Rect[] =>
  list.map(({ x, y, wide, high }) => ({
    ...{ x: x - by, y: y - by, wide: wide + by * 2, high: high + by * 2 },
  }));
/** Free places with some room around them. In less than that, a bubble needn't squeeze. */
function freeIn({ room, size, taken }: Board): readonly Rect[] {
  const things = grown(taken, 12);
  const free: Rect[] = [];
  for (let x = room.x; x <= end(room, 0) - size.wide; x += STEP) {
    for (let y = room.y; y <= end(room, 1) - size.high; y += STEP) {
      const one = at([x, y], size);
      if (!covers(one, things)) {
        free.push(one);
      }
    }
  }
  return free;
}

it("covers nothing where there is a free place, and no other one is much nearer", () => {
  const seen = { free: 0, full: 0, beside: 0 };
  for (let seed = 1; seed <= BOARDS; seed++) {
    const board = boardOf(seed);
    const box = new Dice(seed).pick(board.boxes);
    const spot = at(spotFor(board.size, box, board), board.size);
    expect(outOf(spot, board.room), `seed ${seed}`).toBeLessThan(1e-9);
    const [pages, free] = [grown(board.pages, 20), freeIn(board)];
    if (covers(spot, board.taken)) {
      expect(free.length, `seed ${seed}`).toBe(0);
      expect(end(spot, 1), `seed ${seed}`).toBeCloseTo(end(board.room, 1));
      seen.full += 1;
      continue;
    }
    seen.free += 1;
    const isBeside = !covers(spot, board.pages);
    seen.beside += isBeside ? 1 : 0;
    const costs = free.map((one) => between(one, box) + (covers(one, pages) ? 260 : 0));
    const own = between(spot, box) + (isBeside ? 0 : 260);
    // Of some that are as near, it takes the one at the height of its box, or right of it.
    const same = (board.room.high + board.size.wide) * 0.05;
    expect(own, `seed ${seed}`).toBeLessThan(Math.min(...costs) + same);
  }
  // The boards aren't all empty, and not all full either.
  expect(seen.full).toBeGreaterThan(BOARDS * 0.05);
  expect(seen.beside).toBeGreaterThan(BOARDS * 0.3);
  expect(seen.free - seen.beside).toBeGreaterThan(BOARDS * 0.05);
});

it("stays when something changes somewhere else, and moves away when somebody draws right there", () => {
  for (let seed = 1; seed <= BOARDS; seed++) {
    const board = boardOf(seed);
    const dice = new Dice(seed);
    const box = dice.pick(board.boxes);
    const spot = spotFor(board.size, box, board);
    const own = at(spot, board.size);
    if (covers(own, board.taken) || between(own, box) > 280) {
      continue;
    }
    // Some boxes go, and a nearer place can get free. Others come, but not where the bubble is.
    const left = board.taken.filter(() => dice.next() < 0.7);
    const come = Array.from({ length: 6 }, () => ({
      ...{ x: dice.from(0, 1200), y: dice.from(0, 700), wide: 60, high: 30 },
    })).filter((one) => between(one, own) > 9);
    const after = { ...board, taken: [...left, ...come] };
    expect(spotFor(board.size, box, after, spot, true), `seed ${seed}`).toEqual(spot);
    const drawn = { x: own.x + 10, y: own.y + 10, wide: 40, high: 20 };
    const now = { ...after, taken: [...left, drawn] };
    const next = at(spotFor(board.size, box, now, spot, true), board.size);
    expect(covers(next, [drawn]) && freeIn(now).length > 0, `seed ${seed}`).toBe(false);
  }
});

const SIZE = { wide: 240, high: 110 };
const PAGE: Rect = { x: 400, y: 100, wide: 300, high: 560 };
/** In the middle of its page, and further to the left. */
const [BOX, LEFT]: readonly [Rect, Rect] = [
  { x: 420, y: 200, wide: 260, high: 40 },
  { x: 404, y: 200, wide: 200, high: 40 },
];
const EMPTY: Around = { taken: [BOX], pages: [PAGE], room: WINDOW };

it("stands beside the page of its box, at the same height", () => {
  const [x, y] = spotFor(SIZE, BOX, EMPTY);
  expect([x >= 712 && x < 720, y]).toEqual([true, 200]);
  const [left, top] = spotFor(SIZE, LEFT, { ...EMPTY, taken: [LEFT] });
  expect([left > 380 - 240 && left <= 388 - 240, top]).toEqual([true, 200]);
});

it("goes along with a view that moves, and only goes elsewhere when that is much nearer", () => {
  const beside: Point = [716, 200];
  // The other side is 80 pixels nearer. Nobody moves for that.
  expect(spotFor(SIZE, LEFT, EMPTY, beside)).toEqual(beside);
  // On the page it only stood because there was no room beside it.
  expect(spotFor(SIZE, BOX, EMPTY, [430, 400])).toEqual(beside);
  // Its box has gone to the other end of a long page.
  expect(spotFor(SIZE, { ...BOX, y: 600 }, EMPTY, [716, 60], true)[1]).toBe(600);
});

it("stands at the edge of the window, towards a box that is outside of it", () => {
  const none = { taken: [], pages: [], room: WINDOW };
  const below = { x: 600, y: 1400, wide: 80, high: 40 };
  expect(spotFor(SIZE, below, none)).toEqual([600, end(WINDOW, 1) - 110]);
  const right = { x: 3000, y: 300, wide: 80, high: 40 };
  expect(spotFor(SIZE, right, none)).toEqual([end(WINDOW, 0) - 240, 300]);
});

it("goes to the lower corner that is farther from its box when nothing is free", () => {
  const full = { taken: [WINDOW], pages: [WINDOW], room: WINDOW };
  const low = end(WINDOW, 1) - 110;
  expect(spotFor(SIZE, BOX, full)).toEqual([end(WINDOW, 0) - 240, low]);
  expect(spotFor(SIZE, { ...BOX, x: 900 }, full)).toEqual([8, low]);
});

it("knows what is on a page, and what is free room", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Card: 200 high
    Photo: 80 x 80
    Day: text "Mondays"
  Later: 100 high, only in done`);
  const [name, photo, day, ...others] = thingsOn(laid);
  expect(others).toEqual([]);
  expect(photo).toMatchObject({ wide: 80, high: 80 });
  // Beside its words, a text is free room. And a card only shows its name.
  expect(day?.wide).toBeLessThan(80);
  expect(name).toMatchObject({ high: 12, wide: 42 });
  expect(thingsOn(pageOf("Page: screen"))).toEqual([]);
  expect(thingsOn(laid)).toBe(thingsOn(laid));
});
