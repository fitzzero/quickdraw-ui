// Several arrows at one place: they stand beside each other, and cross only when they have to.
import { expect, it } from "vitest";
import type { Point, Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { type Path, piecesOf, route } from "#board/route";
import { routes } from "#board/side-by-side";
import { isAtEdge, isThrough } from "#board/sketch";

const rect = (x: number, y: number, wide: number, high: number): Rect => ({ x, y, wide, high });
const phone = (column: number, row = 0): Rect => rect(column * 480, row * 974, 390, 844);
/** Whether two of them cross, or run so near to each other that they look like one. */
const isMet = (one: Path, two: Path): boolean =>
  piecesOf(two).some(({ x, y, wide, high }) =>
    isThrough(one, rect(x - 2, y - 2, wide + 4, high + 4)),
  );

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
    expect(paths.slice(k + 1).filter((other) => isMet(path, other))).toEqual([]);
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

it("lets two arrows at the same side of a page cross only when they have to", () => {
  const dice = new Dice(1);
  for (let k = 0; k < 400; k++) {
    // They come out of the page or go into it, or that's what its buttons do, one below the other.
    const [page, hasButtons] = [phone(0), k % 2 === 0];
    let y = -470;
    const beside = Array.from({ length: 2 + dice.below(6) }, () => {
      const box = rect(480, (y += 20 + dice.below(40)), 300, 40 + dice.below(80));
      y += box.high;
      return box;
    });
    const pairs = dice.shuffle(beside).map((there, n) => ({
      ...{ there, here: hasButtons ? rect(12, 40 + n * 100, 366, 44) : page },
      isBack: dice.next() < 0.5,
    }));
    const own = { others: [page, ...beside], pages: ["Page"] };
    const paths = routes(
      pairs.map(({ here, there, isBack }) => ({
        ...{ ...own, from: isBack ? there : here, to: isBack ? here : there },
      })),
    );
    for (const [n, one] of pairs.entries()) {
      for (const [m, two] of pairs.slice(0, n).entries()) {
        const isTurned = one.here.y < two.here.y !== one.there.y < two.there.y;
        const said = JSON.stringify({ one, two, paths });
        expect(isMet(paths[n] ?? [], paths[m] ?? []), said).toBe(hasButtons && isTurned);
      }
    }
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
