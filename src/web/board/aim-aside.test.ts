// A press from the side has to hit what one sees there. So this asks the picture: it lays out the corners of every face
// and of the sides below it in the window, as the painter does, and the last one that it draws there is the one.
import { expect, it } from "vitest";
import { linesOn } from "#board/labels";
import { cellAt, pathOf } from "#board/lay";
import { common, type Point, type Rect, spanOf } from "#board/rect";
import { Dice } from "#board/robot";
import { heightsOn, slabOf } from "#board/stands-out";
import { type Turn, turned, TURNS, within } from "#board/turn";
import { onPane } from "#board/view";
import { targetAside } from "#web/board/aim-aside";
import { surfaceWith } from "#web/board/fixture";
import { look } from "#web/board/look";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

const TEXT = `Chats: screen, 390 x 844
  Head: 64 high, row
    Name: 200 x 40
    New: button "New chat"
  Chat: 90 high, row
    Face: picture, 40 x 40
    Open: button "Open"
  List: rest
    Inner: 300 x 200
      Deep: 100 x 100
Settings: screen, 390 x 844
  Head: 64 high, row
    Save: button "Save"
  Ask: over Settings, middle, 300 x 200
    Yes: button "Yes"
`;
const MEASURE = {
  lettering: { letters: { font: "", size: 11, weight: 400, line: 12 }, zoom: 1, wideOf: () => 0 },
  titles: { font: "", size: 13, weight: 600, line: 18 },
};
const isLeft = ([ax, ay]: Point, [bx, by]: Point, [x, y]: Point): number =>
  (bx - ax) * (y - ay) - (by - ay) * (x - ax);
const isBeside = ([x, y]: Point, [atX, atY]: Point): boolean =>
  Math.abs(x - atX) > 1e-6 || Math.abs(y - atY) > 1e-6;
/** Whether a point is in the shape around these, which has no dents. */
function isAround(points: readonly Point[], at: Point): boolean {
  const { x, y, wide, high } = spanOf(points.map(([left, top]) => around(left, top)));
  const nearest: Point = [
    Math.max(x, Math.min(at[0], x + wide)),
    Math.max(y, Math.min(at[1], y + high)),
  ];
  if (isBeside(nearest, at)) {
    // Mostly it's far away.
    return false;
  }
  // It's outside when a line through two of them has all others on one side, and this one on the other.
  return !points.some((one) =>
    points.some((two) => {
      const sides = points.map((point) => isLeft(one, two, point));
      const own = isLeft(one, two, at);
      const isEdge = one !== two && Math.hypot(one[0] - two[0], one[1] - two[1]) > 1e-9;
      return isEdge && sides.every((side) => side <= 1e-6) && own > 1e-6;
    }),
  );
}
const around = (x: number, y: number): Rect => ({ x, y, wide: 0, high: 0 });
/** What is drawn last at this point of the window. */
function seenAt(surface: Surface, at: Point): string | undefined {
  const { view, pane, camera } = surface;
  let [found, last]: [string | undefined, number] = [undefined, -1];
  if (!camera) {
    return undefined;
  }
  for (const { laid, at: corner } of surface.sheets.all) {
    const { foot, thick } = heightsOn(laid);
    for (const { at: k, isBare } of laid.page.cells) {
      if (isBare || !laid.part.isThere[k]) {
        continue;
      }
      const { x, y, wide, high }: Rect = slabOf(laid, k);
      const cornersAt = (height: number): readonly Point[] =>
        [
          [x, y],
          [x + wide, y],
          [x + wide, y + high],
          [x, y + high],
        ].map(([left = 0, top = 0]) => {
          const flat = onPane(view, pane, [corner[0] + left, corner[1] + top]);
          return turned(camera, pane, flat, height * view.zoom * camera.rise);
        });
      const [from, to] = [foot[k] ?? 0, (foot[k] ?? 0) + (thick[k] ?? 0)];
      const face = cornersAt(to);
      const isFace = isAround(face, at);
      const isHit = isFace || isAround([...face, ...cornersAt(from)], at);
      const when = isFace ? to * 2 : from * 2 + 1;
      if (isHit && when >= last) {
        [found, last] = [pathOf(laid.page, cellAt(laid.page, k).at), when];
      }
    }
  }
  return found;
}

it("selects from the side what one sees there, down to the sides of a slab", () => {
  const surface = surfaceWith(TEXT, { Chats: [0, 0], Settings: [430, 0] });
  surface.pick("Settings.Ask");
  const dice = new Dice(11);
  const hits = new Set<string>();
  const turns: readonly Turn[] = [...TURNS.slice(1), [-20, 30], [40, -10]];
  for (let k = 0; k < 4000; k++) {
    if (k % 400 === 0) {
      surface.turnTo(turns[(k / 400) % turns.length] as Turn, true);
      surface.view = { x: 410, y: 420, zoom: k < 2000 ? 0.8 : 1.6 };
    }
    const at: Point = [dice.from(0, surface.pane.wide), dice.from(0, surface.pane.high)];
    const seen = seenAt(surface, at);
    const target = targetAside(surface, at, MEASURE);
    // The names of pages lie on the board, where no slab is.
    const found = target?.isName ? undefined : target?.path;
    expect(found, `at ${at.join()} from ${surface.turning.at.join()}`).toBe(seen);
    if (seen) {
      hits.add(seen);
    }
  }
  // All of them have been hit, however small they are.
  expect(hits.size).toBe(15);
});

/** Three pages beside each other. On each of them, words stand right above a list and right below it. */
const LISTS = ["One", "Two", "Three"]
  .map(
    (name) => `${name}: screen, 390 x 844
  Top: row
    Chats: title "Your chats", rest
    New: button "New"
  Open: text "3 are open"
  List: rest
    Chat: 90 high, row
      Face: picture, 40 x 40
      Says: text "See you at six", rest
      Go: button "Go"
    Others: link "All others"
  Next: text "The next one begins in 6:41:12"
  Tabs: row
    Home: button "Home"
    People: button "People"
`,
  )
  .join("");
/**
 * Points all over the letters of a line: from the upper edge of a large one down to where it stands. The first and the
 * last letter have about a pixel of room beside them.
 */
const pointsOn = ({ x, y, wide, high }: Rect, size: number): readonly Point[] =>
  [0, 0.2, 0.4, 0.6, 0.8, 1].flatMap((across) =>
    [-0.36, 0, 0.34].map(
      (down): Point => [x + 1 + (wide - 2) * across, y + high / 2 + size * down],
    ),
  );

it("covers no words with a layer above or below them, from each side", () => {
  const surface = surfaceWith(LISTS, { One: [0, 0], Two: [430, 0], Three: [860, 0] });
  look(surface, "all");
  [surface.view, surface.goal] = [surface.goal ?? surface.view, undefined];
  let count = 0;
  for (const turn of TURNS.slice(1)) {
    surface.turnTo(turn, true);
    for (const { laid, at: corner } of surface.sheets.all) {
      const { page, part, means } = laid;
      const { foot, thick } = heightsOn(laid);
      for (const cell of page.cells.filter(({ at }) => part.words[at])) {
        const { at, look: own } = cell;
        const points = linesOn(part, cell, means.ruler.linesOf(part, at)).flatMap((line) =>
          pointsOn(line, own.words.size),
        );
        for (const [x, y] of points) {
          const height = (foot[at] ?? 0) + (thick[at] ?? 0);
          const seen = surface.seen([corner[0] + x, corner[1] + y], height);
          const path = pathOf(page, at);
          expect(seenAt(surface, seen), `on ${path} from ${turn.join()}`).toBe(path);
          count++;
        }
      }
    }
  }
  expect(count).toBeGreaterThan(1000);
});

/**
 * What a line from the eye meets first, by the heights alone. While it goes down, its point of the board moves evenly. So
 * for each slab, that's the highest point where the line is above it.
 */
function nearestAt(surface: Surface, at: Point): string | undefined {
  let [found, highest]: [string | undefined, number] = [undefined, -1];
  const [low, high] = [surface.pointAt(at, 0), surface.pointAt(at, 1)];
  for (const { laid, at: corner } of surface.sheets.all) {
    const { foot, thick } = heightsOn(laid);
    for (const { at: k, isBare } of laid.page.cells) {
      if (isBare || !laid.part.isThere[k]) {
        continue;
      }
      const { x, y, wide, high: tall }: Rect = slabOf(laid, k);
      const from = foot[k] ?? 0;
      let [least, most] = [from, from + (thick[k] ?? 0)];
      for (const [way, start, size] of [
        [0, corner[0] + x, wide],
        [1, corner[1] + y, tall],
      ] as const) {
        const by = high[way] - low[way] || 1e-12;
        const [one, two] = [(start - low[way]) / by, (start + size - low[way]) / by];
        [least, most] = [Math.max(least, Math.min(one, two)), Math.min(most, Math.max(one, two))];
      }
      if (least <= most && most >= highest) {
        [found, highest] = [pathOf(laid.page, cellAt(laid.page, k).at), most];
      }
    }
  }
  return found;
}

/** Whether a box goes on behind the eye. The graphics card cuts that off, but this test only knows whole boxes. */
function isBehind({ sheets, view, pane, camera }: Surface): boolean {
  return sheets.all.some(({ laid, at: [left, top] }) =>
    laid.page.cells.some(({ at }) => {
      const { x, y, wide, high } = slabOf(laid, at);
      return [x, x + wide].some((across) =>
        [y, y + high].some((down) => {
          const [toX, toY] = onPane(view, pane, [left + across, top + down]);
          const [right, below] = [toX - pane.wide / 2, toY - pane.high / 2];
          return camera ? 1 + camera.right[2] * right + camera.down[2] * below < 0.1 : false;
        }),
      );
    }),
  );
}

it("draws last what is nearest to the eye, so nobody needs to know how far away each pixel is", () => {
  const dice = new Dice(12);
  let [count, others] = [0, 0];
  for (let board = 0; board < 10; board++) {
    const surface = surfaceWith(anyPages(dice));
    let isOut = false;
    for (let k = 0; k < 120; k++) {
      if (k % 4 === 0) {
        surface.turnTo(within([dice.from(-60, 60), dice.from(-60, 60)]), true);
        surface.view = { x: dice.from(0, 1300), y: dice.from(0, 1800), zoom: dice.from(0.3, 1.6) };
        isOut = isBehind(surface);
      }
      if (isOut) {
        continue;
      }
      const at: Point = [dice.from(0, surface.pane.wide), dice.from(0, surface.pane.high)];
      const seen = seenAt(surface, at);
      const near = nearestAt(surface, at);
      if (seen !== near) {
        // With too little room, boxes lie in each other, and then nobody can say which of them is nearer.
        const [one, two] = [seen, near].map((path = "") => seenRect(surface, path));
        const where = `at ${at.join()} from ${surface.turning.at.join()}`;
        expect(one && two && common(one, two), `${seen} and ${near} ${where}`).toBeGreaterThan(0);
        others++;
      }
      count += seen ? 1 : 0;
    }
  }
  expect(count).toBeGreaterThan(200);
  expect(others).toBeLessThan(count / 100);
});
/** Four pages beside each other, with rows, buttons and boxes in boxes. */
function anyPages(dice: Dice): string {
  const line = (deep: number, words: string): string => `${"  ".repeat(deep)}${words}`;
  const inside = (deep: number, name: string): readonly string[] => {
    const kind = dice.below(deep > 4 ? 2 : 4);
    if (kind === 0) {
      return [line(deep, `${name}: button "Go ${name}"`)];
    }
    if (kind === 1) {
      return [line(deep, `${name}: ${40 + dice.below(120)} x ${40 + dice.below(60)}`)];
    }
    const all = [0, 1, 2].slice(0, 1 + dice.below(3));
    return [
      line(deep, `${name}${kind === 2 ? ": row" : ""}`),
      ...all.flatMap((k) => inside(deep + 1, `${name}${k}`)),
    ];
  };
  return ["One", "Two", "Three", "Four"]
    .flatMap((page) => [
      `${page}: screen, 390 x 844`,
      ...["A", "B", "C", "D"].flatMap((name) => inside(1, name)),
    ])
    .map((one) => `${one}\n`)
    .join("");
}
