import { expect, it } from "vitest";
import { arrange } from "#board/arrange";
import { between, center, end, type Point, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { longOf, partOf, type Path, piecesOf, route } from "#board/route";
import { type Among, routes } from "#board/side-by-side";
import { cuts, isAtEdge, isThrough, sketch } from "#board/sketch";

const rect = (x: number, y: number, wide: number, high: number): Rect => ({ x, y, wide, high });
const phone = (column: number, row = 0): Rect => rect(column * 480, row * 974, 390, 844);
const cornersOf = (path: Path): number => path.length - 2;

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

/** A box on a board, and the page that it's on. It can be that page itself. */
interface Spot {
  readonly box: Rect;
  readonly page: Rect;
}
/** Up to ten pages anywhere, moved apart as the board does it. */
function pagesFrom(dice: Dice): readonly Rect[] {
  const sizes = Array.from({ length: 3 + dice.below(8) }, (_, k) => ({
    ...{ name: `${k}`, wide: 150 + dice.below(500), high: 150 + dice.below(500) },
  }));
  const wanted = sizes.map(({ name }) => [name, [dice.below(1800), dice.below(1200)]] as const);
  const places = arrange(sizes, new Map(wanted));
  return sizes.map(({ name, wide, high }) => {
    const [x, y] = places.get(name) ?? [0, 0];
    return rect(x, y, wide, high);
  });
}
function spotOn(page: Rect, dice: Dice): Spot {
  const [wide, high] = [30 + dice.below(page.wide - 60), 20 + dice.below(60)];
  const [x, y] = [dice.below(page.wide - wide), dice.below(page.high - high)];
  return { page, box: dice.next() < 0.3 ? page : rect(page.x + x, page.y + y, wide, high) };
}
/**
 * Whether there is any free way with four corners: out at a side, up or down, along, up or down again, and in. This
 * tries every line right beside a page, one after the other. So it has nothing in common with how `route` looks.
 */
function hasWay(from: Spot, to: Spot, others: readonly Rect[]): boolean {
  if (from.box === from.page && to.box !== to.page) {
    return hasWay(to, from, others);
  }
  // With less room at both sides nobody would see it there.
  const walls = others.map(({ x, y, wide, high }) => rect(x - 2, y - 2, wide + 4, high + 4));
  const isFree = (one: Point, two: Point): boolean =>
    !walls.some((wall) => cuts(between(one, two), wall));
  const all = [from.page, to.page, ...walls];
  const beside = all.flatMap((one) => [one.x, end(one, 0)]);
  const lanes = all.flatMap((one) => [one.y, end(one, 1)]);
  const sideOf = ({ box, page }: Spot, x: number): number | undefined =>
    x <= page.x ? box.x : x >= end(page, 0) ? end(box, 0) : undefined;
  /** At a page it arrives as near as it can to where it comes from. */
  const heightFor = (lane: number): number => {
    const corner = Math.min(28, to.box.high / 2);
    const isAnywhere = from.box !== from.page && to.box === to.page;
    const nearest = Math.max(to.box.y + corner, Math.min(lane, end(to.box, 1) - corner));
    return isAnywhere ? nearest : center(to.box, 1);
  };
  const out = center(from.box, 1);
  return beside.some((x) => {
    const first = sideOf(from, x);
    const isOut = first !== undefined && isFree([first, out], [x, out]);
    return (isOut ? lanes : []).some(
      (lane) =>
        isFree([x, out], [x, lane]) &&
        beside.some((there) => {
          const [last, into] = [sideOf(to, there), heightFor(lane)];
          return (
            last !== undefined &&
            isFree([x, lane], [there, lane]) &&
            isFree([there, lane], [there, into]) &&
            isFree([there, into], [last, into])
          );
        }),
    );
  });
}

it("never goes through another page when four corners are enough to go around it", () => {
  const dice = new Dice(1);
  let around = 0;
  for (let k = 0; k < 500; k++) {
    const pages = pagesFrom(dice);
    const ends = Array.from({ length: 6 }, () => {
      const [home, goal] = dice.shuffle(pages) as [Rect, Rect];
      return [spotOn(home, dice), spotOn(goal, dice)] as const;
    });
    const all = ends.map(
      ([from, to]): Among => ({
        ...{ from: from.box, to: to.box, others: pages },
        pages: [pages.indexOf(from.page), pages.indexOf(to.page)],
      }),
    );
    // Alone it's the same as together with others, which it makes room for.
    for (const paths of [all.map(route), routes(all)]) {
      for (const [n, path] of paths.entries()) {
        const [from, to] = ends[n] as (typeof ends)[number];
        const others = pages.filter((page) => page !== from.page && page !== to.page);
        const said = JSON.stringify({ from, to, others, path });
        const isBlocked = others.some((page) => isThrough(path, page));
        expect(isBlocked && hasWay(from, to, others), said).toBe(false);
        expect(isAtEdge(from.box, path[0] as Point), said).toBe(true);
        expect(isAtEdge(to.box, path.at(-1) as Point), said).toBe(true);
        expect(piecesOf(path).every(({ wide, high }) => (wide === 0) !== (high === 0))).toBe(true);
        around += cornersOf(path) === 4 ? 1 : 0;
      }
    }
  }
  // Or it would say little.
  expect(around).toBeGreaterThan(300);
});

/** A column in a back end, and what is in it. */
const column = (x: number): readonly Rect[] => [
  rect(x, 0, 80, 130),
  ...[10, 50, 90].map((y) => rect(x + 8, y, 64, 30)),
];
/** Its columns, in pictures: the boxes are A, B and C in the first one, and so on. */
const inPicture = (columns: readonly (readonly Rect[])[]): Parameters<typeof sketch>[0] =>
  columns.flatMap((boxes, k) =>
    boxes.map((box, n) => [n === 0 ? "." : ("ABCDEFGHI"[k * 3 + n - 1] ?? ""), box] as const),
  );

it("goes around the page in between, over it or below it", () => {
  const pages = [0, 520, 1040].map((x) => rect(x, 0, 390, 240));
  const [home, , pay] = pages as [Rect, Rect, Rect];
  const [cart, buy] = [rect(26, 80, 338, 40), rect(1066, 80, 338, 40)];
  const paths = routes([
    { from: cart, to: buy, others: pages, pages: ["Home", "Pay"] },
    { from: pay, to: home, others: pages, pages: ["Pay", "Home"] },
  ]);
  const boxes = [...pages.map((page) => [".", page] as const), ["C", cart], ["B", buy]] as const;
  expect(sketch(boxes, paths, [26, 20])).toBe(`
               ┌───────────────────────┐
               │                       │
               │                       │
...............│    ...............    │...............
...............│    ...............    │...............
...............│    ...............    │...............
...............│    ...............    │...............
.CCCCCCCCCCCCC.│    ...............    │.BBBBBBBBBBBBB.
.CCCCCCCCCCCCC─┘    ...............    └>BBBBBBBBBBBBB.
...............     ...............     ...............
...............     ...............     ...............
...............     ...............     ...............
...............     ...............     ...............
...............     ...............     ...............
...............     ...............     ...............
       ^                                       │
       └───────────────────────────────────────┘
`);
});

it("goes through the gap between two columns, although that's only 10 pixels wide", () => {
  const columns = [column(0), column(90)];
  const [, a, b] = columns[0] as [Rect, Rect, Rect];
  const [, d, , f] = columns[1] as [Rect, Rect, Rect, Rect];
  const own = { others: [rect(-10, -10, 190, 150), ...columns.flat()], pages: ["Back end"] };
  const paths = routes([
    { ...own, from: a, to: f },
    { ...own, from: d, to: b },
  ]);
  expect(sketch(inPicture(columns), paths, [2, 10])).toBe(`
........................................     ........................................
....AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA....     ....DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD....
....AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA────┐   ┌────DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD....
....AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA....│   │....DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD....
........................................│   │........................................
....BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB....│   │....EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE....
....BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB<───┼───┘....EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE....
....BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB....│    ....EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE....
........................................│    ........................................
....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC....│    ....FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF....
....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC....└───────>FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF....
....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC....     ....FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF....
........................................     ........................................
`);
});

it("makes a small bow where two boxes have no room between them for a line, but no long one", () => {
  const page = rect(0, 0, 600, 400);
  const pathOf = (from: Rect, to: Rect): Path => route({ from, to, others: [page, from, to] });
  expect(pathOf(rect(20, 40, 60, 40), rect(92, 40, 60, 40))).toEqual([
    [50, 80],
    [50, 100],
    [120, 100],
    [120, 80],
  ]);
  // This column fills the page, so a bow would go over all of it. There one only sees a head between the two.
  expect(pathOf(rect(20, 180, 270, 40), rect(302, 10, 270, 380))).toEqual([
    [290, 200],
    [302, 200],
  ]);
});

it("lets one follow every arrow of a back end, also to a column further away", () => {
  const columns = [column(0), column(96), column(192)];
  const [[, a, b, c], [, d, e, f], [, g, h, i]] = columns as [Rect[], Rect[], Rect[]];
  const own = { others: [rect(-16, -10, 304, 150), ...columns.flat()], pages: ["Back end"] };
  const pairs = [
    [a, d],
    [b, f],
    [e, b],
    [e, h],
    [a, g],
    [f, c],
    [i, c],
  ] as [Rect, Rect][];
  const paths = routes(pairs.map(([from, to]) => ({ ...own, from, to, isAlways: true })));
  expect(sketch(inPicture(columns), paths, [4, 10])).toBe(`
          ┌───────────────────────────────────────────────┐
          │                                               │
          │                                               │
          │                                               │
          │                                               │
          │                                               │
..........│.........    ....................    ..........v.........
..AAAAAAAAAAAAAAAA..    ..DDDDDDDDDDDDDDDD..    ..GGGGGGGGGGGGGGGG..
..AAAAAAAAAAAAAAAA───────>DDDDDDDDDDDDDDDD..    ..GGGGGGGGGGGGGGGG..
..AAAAAAAAAAAAAAAA..    ..DDDDDDDDDDDDDDDD..    ..GGGGGGGGGGGGGGGG..
....................    ....................    ....................
..BBBBBBBBBBBBBBBB<───────EEEEEEEEEEEEEEEE..    ..HHHHHHHHHHHHHHHH..
..BBBBBBBBBBBBBBBB..    ..EEEEEEEEEEEEEEEE───────>HHHHHHHHHHHHHHHH..
..BBBBBBBBBBBBBBBB────┐ ..EEEEEEEEEEEEEEEE..    ..HHHHHHHHHHHHHHHH..
....................  │ ....................    ....................
..CCCCCCCCCCCCCCCC..  └──>FFFFFFFFFFFFFFFF..    ..IIIIIIIIIIIIIIII..
..CCCCCCCCCCCCCCCC..    ..FFFFFFFFFFFFFFFF..    ..IIIIIIIIIIIIIIII..
..CCCCCCCCCCCCCCCC<───────FFFFFFFFFFFFFFFF..    ..IIIIIIIIIIIIIIII..
...........^........    ....................    ..........│.........
           │                                              │
           │                                              │
           │                                              │
           └──────────────────────────────────────────────┘
`);
});

it("crosses out no name on its own two pages, but comes from above or from the other side", () => {
  const pages = [rect(0, 0, 128, 180), rect(224, 0, 264, 180), rect(224, 300, 264, 80)];
  const boxes = {
    S: rect(16, 20, 96, 40),
    ...{ U: rect(240, 20, 64, 40), A: rect(320, 20, 64, 40), E: rect(400, 20, 72, 40) },
    ...{ W: rect(240, 100, 104, 40), G: rect(360, 100, 112, 40) },
    M: rect(240, 320, 104, 40),
  };
  const own = { others: pages, inside: Object.values(boxes) };
  const paths = [
    route({ ...own, from: boxes.S, to: boxes.E }),
    route({ ...own, from: boxes.M, to: boxes.G }),
  ];
  const seen = [...pages.map((page) => [".", page] as const), ...Object.entries(boxes)];
  expect(sketch(seen, paths, [8, 20])).toBe(`
                  ┌───────────────────────────────────┐
                  │                                   │
                  │                                   │
................  │         ..........................v......
..SSSSSSSSSSSS..  │         ..UUUUUUUU..AAAAAAAA..EEEEEEEEE..
..SSSSSSSSSSSS────┘         ..UUUUUUUU..AAAAAAAA..EEEEEEEEE..
................            .................................
................            .................................
................            ..WWWWWWWWWWWWW..GGGGGGGGGGGGGG..
................            ..WWWWWWWWWWWWW..GGGGGGGGGGGGGG<───┐
................            .................................  │
................            .................................  │
                                                               │
                                                               │
                                                               │
                                                               │
                                                               │
                                                               │
                            .................................  │
                            ..MMMMMMMMMMMMM..................  │
                            ..MMMMMMMMMMMMM────────────────────┘
                            .................................
`);
});

it("takes a side of a box with nothing in front of it, wherever there is one", () => {
  const dice = new Dice(1);
  let count = 0;
  for (let k = 0; k < 500; k++) {
    // Two pages anywhere beside each other, each with rows of boxes in it.
    const pages = [0, 1].map((n) =>
      rect(n * 700 + dice.below(200), dice.below(900), 300 + dice.below(200), 340),
    );
    const boxes = pages.map(({ x, y, wide }) =>
      [20, 100, 180, 260].flatMap((top) => {
        const many = 1 + dice.below(4);
        const each = (wide - 20) / many;
        return Array.from({ length: many }, (_, n) =>
          rect(x + 15 + n * each, y + top, each - 10, 60),
        );
      }),
    );
    const [from, to] = boxes.map((all) => dice.pick(all)) as [Rect, Rect];
    const inside = boxes.flat();
    const path = route({ from, to, others: pages, inside });
    // From the middle of each of its sides, straight to the edge of its page.
    const isOpen = (box: Rect, page: Rect): boolean => {
      const [x, y] = [center(box, 0), center(box, 1)];
      const title = rect(page.x, page.y - 30, page.wide / 2, 30);
      const ways = [
        rect(page.x, y, box.x - page.x, 0),
        rect(end(box, 0), y, end(page, 0) - end(box, 0), 0),
      ];
      ways.push(
        rect(x, page.y - 30, 0, box.y - page.y + 30),
        rect(x, end(box, 1), 0, end(page, 1) - end(box, 1)),
      );
      return ways.some((way) => ![...inside, title].some((one) => one !== box && cuts(way, one)));
    };
    if (isOpen(from, pages[0] as Rect) && isOpen(to, pages[1] as Rect)) {
      count++;
      const crossed = inside.filter((one) => one !== from && one !== to && isThrough(path, one));
      expect(crossed, JSON.stringify({ from, to, pages, inside, path })).toEqual([]);
    }
  }
  expect(count).toBeGreaterThan(100);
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

it("crosses out no page name across two rows of pages, even from whole-board distance", () => {
  const pages = {
    Landing: rect(0, 0, 1280, 800),
    LandingPhone: rect(1370, 0, 390, 844),
    SignIn: rect(1920, 0, 390, 844),
    Shelf: rect(0, 974, 1280, 800),
    ShelfPhone: rect(1370, 974, 390, 844),
    Basket: rect(1920, 974, 390, 844),
  };
  const signInBtn = rect(1160, 28, 96, 44);
  const lookBtn = rect(24, 320, 140, 44);
  const breadBox = rect(24, 1100, 380, 220);
  const others = Object.values(pages);
  const inside = [signInBtn, lookBtn, breadBox];
  const paths = [
    route({ from: signInBtn, to: pages.SignIn, others, inside }),
    route({ from: lookBtn, to: pages.Shelf, others, inside }),
    route({ from: breadBox, to: pages.Basket, others, inside }),
  ];
  // At whole-board zoom (~0.31), a 26px page title takes ~84 board pixels above its page.
  const zoom = Math.min(1000 / 2310, 600 / 1818);
  const titleHigh = Math.round(26 / zoom);
  const pageTitles = Object.entries(pages).map(
    ([name, p]) =>
      [
        name,
        rect(p.x, p.y - titleHigh, Math.min(p.wide, Math.max(p.wide / 2, 140 / zoom)), titleHigh),
      ] as const,
  );
  for (const [arrowIndex, path] of paths.entries()) {
    for (const [name, titleRect] of pageTitles) {
      expect(isThrough(path, titleRect), `arrow ${arrowIndex} through ${name}`).toBe(false);
    }
  }
});
