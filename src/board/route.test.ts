import { expect, it } from "vitest";
import { arrange } from "#board/arrange";
import { end, holds, isDeepIn, type Point, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { longOf, partOf, type Path, piecesOf, route } from "#board/route";
import { routes } from "#board/side-by-side";

const rect = (x: number, y: number, wide: number, high: number): Rect => ({ x, y, wide, high });
const phone = (column: number, row = 0): Rect => rect(column * 480, row * 974, 390, 844);
const cornersOf = (path: Path): number => path.length - 2;
const isAtEdge = (box: Rect, point: Point): boolean =>
  holds(box, point) && !isDeepIn({ x: point[0], y: point[1], wide: 0, high: 0 }, box, [0, 0]);
/** Whether it goes through this box, and not only along its edge. */
const isThrough = (path: Path, box: Rect): boolean =>
  piecesOf(path).some(
    (piece) =>
      piece.x < end(box, 0) - 1 &&
      end(piece, 0) > box.x + 1 &&
      piece.y < end(box, 1) - 1 &&
      end(piece, 1) > box.y + 1,
  );
/** Two boxes anywhere, that are at least so far apart. Below zero, one can lie on the other. */
function pairOf(dice: Dice, least = Number.NEGATIVE_INFINITY): readonly [Rect, Rect] {
  const box = (): Rect =>
    rect(dice.below(2000), dice.below(2000), 40 + dice.below(400), 40 + dice.below(400));
  const [one, two] = [box(), box()];
  const gaps = [one.x - end(two, 0), two.x - end(one, 0), one.y - end(two, 1), two.y - end(one, 1)];
  return Math.max(...gaps) < least ? pairOf(dice, least) : [one, two];
}

it("goes from the middle of a side to the middle of the one that faces it", () => {
  const [one, two] = [phone(0), phone(1)];
  const others = [one, two];
  expect(route({ from: one, to: two, others })).toEqual([
    [390, 422],
    [480, 422],
  ]);
  expect(route({ from: two, to: one, others })).toEqual([
    [480, 422],
    [390, 422],
  ]);
  // One below the other, and not quite: then it turns between them.
  const below = rect(100, 974, 390, 844);
  expect(route({ from: one, to: below, others: [one, below] })).toEqual([
    [195, 844],
    [195, 929],
    [295, 929],
    [295, 974],
  ]);
});

it("leaves the page of a box by the shortest way, and arrives at the edge of the other one", () => {
  const [one, two] = [phone(0), phone(1)];
  const others = [one, two];
  const save = rect(12, 700, 366, 44);
  // At the height of the button, and not in the middle of the page.
  expect(route({ from: save, to: two, others })).toEqual([
    [378, 722],
    [480, 722],
  ]);
  // It stays away from a corner, because the name of a page and its round edge are there.
  const back = rect(12, 4, 40, 20);
  expect(route({ from: back, to: two, others }).at(-1)).toEqual([480, 28]);
  // A box in another page is another matter: there it goes to the middle of that box.
  const field = rect(520, 300, 200, 60);
  expect(route({ from: save, to: field, others })).toEqual([
    [378, 722],
    [435, 722],
    [435, 330],
    [520, 330],
  ]);
  // The other way round it's the same way.
  expect(route({ from: field, to: save, others })).toEqual(
    [...route({ from: save, to: field, others })].reverse(),
  );
});

it("turns four times at most, goes only across or down, and begins and ends at its boxes", () => {
  const dice = new Dice(1);
  for (let k = 0; k < 2000; k++) {
    const [from, to] = pairOf(dice);
    // Every other time, there is something else that it could run into.
    const others = k % 2 === 0 ? [] : [from, to, ...pairOf(dice), ...pairOf(dice)];
    const path = route({ from, to, others });
    const said = JSON.stringify({ from, to, others, path });
    expect(cornersOf(path), said).toBeLessThanOrEqual(4);
    expect(cornersOf(path), said).toBeGreaterThanOrEqual(0);
    expect(piecesOf(path).every(({ wide, high }) => (wide === 0) !== (high === 0))).toBe(true);
    expect(isAtEdge(from, path[0] as Point), said).toBe(true);
    expect(isAtEdge(to, path.at(-1) as Point), said).toBe(true);
    expect(route({ from, to, others }), said).toEqual(path);
  }
});

it("doesn't jump when a box grows by a pixel", () => {
  /** How far the corners of the first way are from the second way. */
  const off = (one: Path, two: Path): number =>
    Math.max(
      ...one.map(([x, y]) =>
        Math.min(
          ...piecesOf(two).map((piece) =>
            Math.hypot(
              Math.max(piece.x - x, 0, x - end(piece, 0)),
              Math.max(piece.y - y, 0, y - end(piece, 1)),
            ),
          ),
        ),
      ),
    );
  const jumps = (least?: number): number => {
    const dice = new Dice(1);
    let count = 0;
    for (let k = 0; k < 2000; k++) {
      const [one, two] = pairOf(dice, least);
      const before = route({ from: one, to: two, others: [] });
      const grown = ({ wide, high, ...at }: Rect): readonly Rect[] => [
        { ...at, wide: wide + 1, high },
        { ...at, wide, high: high + 1 },
      ];
      const after = [
        ...grown(one).map((from) => route({ from, to: two, others: [] })),
        ...grown(two).map((to) => route({ from: one, to, others: [] })),
      ];
      count += after.filter((path) => Math.max(off(path, before), off(before, path)) > 2).length;
    }
    return count;
  };
  // As pages lie on a board, with some room between them.
  expect(jumps(40)).toBe(0);
  // Somewhere it has to change sides: where the last room between two boxes goes. That's seldom, of 8,000.
  expect(jumps()).toBeLessThan(10);
});

it("goes around what is in its way", () => {
  // On a board of twelve pages in rows, no arrow goes through a page that it has nothing to do with.
  const sizes = Array.from({ length: 12 }, (_, k) => ({ name: `${k}`, wide: 390, high: 844 }));
  const places = arrange(sizes, new Map());
  const pages = sizes.map(({ name, wide, high }) => {
    const [x, y] = places.get(name) ?? [0, 0];
    return rect(x, y, wide, high);
  });
  for (const one of pages) {
    const button = rect(one.x + 12, one.y + 300, 200, 44);
    for (const to of pages.filter((page) => page !== one)) {
      for (const from of [one, button]) {
        const path = route({ from, to, others: pages });
        const others = pages.filter((page) => page !== one && page !== to);
        expect(
          others.filter((page) => isThrough(path, page)),
          JSON.stringify({ from, to, path }),
        ).toEqual([]);
        expect(isThrough(path, to)).toBe(false);
      }
    }
  }
});

it("goes from a box to the page that it is in", () => {
  const [page, button] = [phone(0), rect(12, 300, 366, 44)];
  const path = route({ from: button, to: page, others: [page, button] });
  expect(cornersOf(path)).toBe(2);
  expect(isAtEdge(button, path[0] as Point)).toBe(true);
  expect(isAtEdge(page, path.at(-1) as Point)).toBe(true);
  // One can see it, because it runs outside of the page.
  expect(Math.max(...path.map(([x]) => x))).toBeGreaterThan(end(page, 0) + 10);
  // And one from a box to itself does no harm.
  expect(cornersOf(route({ from: button, to: button, others: [page] }))).toBeGreaterThan(0);
});

it("lets several arrows at one side stand beside each other, in the order of where they go", () => {
  const page = phone(0);
  const others = [220, 440, 0].map((y) => rect(480, y, 390, 200));
  const pages = [page, ...others];
  const all = others.map((to) => ({ from: page, to, others: pages, pages: ["Page"] }));
  const paths = routes(all);
  // The middle of the page is at 422. To the highest page goes the highest one.
  expect(paths.map((path) => path[0])).toEqual([
    [390, 422],
    [390, 436],
    [390, 408],
  ]);
  // None of them crosses another one.
  for (const [k, path] of paths.entries()) {
    for (const other of paths.slice(k + 1)) {
      const crossed = piecesOf(other).filter((piece) =>
        isThrough(path, rect(piece.x - 2, piece.y - 2, piece.wide + 4, piece.high + 4)),
      );
      expect(crossed).toEqual([]);
    }
  }
  // One alone stays in the middle, whoever else is on the board.
  const far = { from: phone(5), to: phone(6), others: pages, pages: ["Page"] };
  expect(routes([...all, far]).at(-1)).toEqual(route(far));
  // Where the side has too little room for that, they are nearer together, and none is beside it.
  const low = rect(0, 0, 100, 30);
  const crowd = [0, 1, 2, 3, 4].map((k) => rect(400, k * 100 - 200, 100, 60));
  for (const [first] of routes(crowd.map((to) => ({ from: low, to, others, pages: ["Page"] })))) {
    expect(isAtEdge(low, first as Point)).toBe(true);
  }
});

it("makes no room for an arrow that nobody sees together with it", () => {
  const others = [phone(0), phone(1), phone(0, 1), phone(1, 1)] as const;
  const [a, b, c, d] = others;
  // Both run through between the two rows, at the same height.
  const down = { from: a, to: d, others, pages: ["A", "D"] };
  const up = { from: c, to: b, others, pages: ["C", "B"] };
  const [first, second] = [route(down), route(up)];
  expect(first[1]?.[1]).toBe(second[1]?.[1]);
  expect(routes([down, up])).toEqual([first, second]);
  // With a page in common, they stand beside each other there.
  const [one, two] = routes([down, { ...up, pages: ["C", "A"] }]);
  expect(Math.abs((one?.[1]?.[1] ?? 0) - (two?.[1]?.[1] ?? 0))).toBe(14);
});

it("draws only a part of an arrow: from so far along it to so far", () => {
  const path = route({ from: phone(0), to: rect(480, 0, 390, 300), others: [] });
  const long = longOf(path);
  expect(partOf(path, 0, long)).toEqual(path);
  // Of nothing, there's nothing to draw.
  expect(partOf(path, 50, 50)).toEqual([]);
  for (const share of [0.1, 0.5, 0.9]) {
    const [first, rest] = [partOf(path, 0, long * share), partOf(path, long * share, long)];
    expect(longOf(first)).toBeCloseTo(long * share);
    expect(longOf(rest)).toBeCloseTo(long * (1 - share));
    expect(first.slice(0, -1)).toEqual(path.slice(0, first.length - 1));
    expect(rest.slice(1)).toEqual(path.slice(1 - rest.length));
    expect(rest[0]).toEqual(first.at(-1));
  }
});
