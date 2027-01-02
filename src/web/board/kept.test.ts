// Whoever turns the board still sees all that they have seen before, and gets back to where they were.
import { expect, it } from "vitest";
import { cornersOf } from "#board/keep";
import { rectOf } from "#board/lay";
import { end, holds, type Point, type Rect, spanOf } from "#board/rect";
import { Dice } from "#board/robot";
import { heightsOn } from "#board/stands-out";
import { FRONT, type High, through, type Turn, TURNS, within } from "#board/turn";
import { clearIn, type View } from "#board/view";
import { surfaceWith } from "#web/board/fixture";
import { look } from "#web/board/look";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { highOn } from "#web/board/turned";

const TEXT = ["One", "Two", "Three"]
  .map(
    (name) => `${name}: screen, 390 x 844
  Head: 64 high, row
    Save: button "Save"
  Card: 200 high
    Inner: 300 x 100
`,
  )
  .join("");
/**
 * One of these stands turned, and one lies far below the board with a box on it that is turned as well. The last one floats so
 * high that it goes past the eye when somebody comes nearer.
 */
const DEEP = TEXT.replace("One: screen, 390 x 844", "One: screen, 390 x 844, turned 40 right")
  .replace("Two: screen, 390 x 844", "Two: screen, 390 x 844, 300 behind One")
  .replace(/(Two[^]*?)Card: 200 high/, "$1Card: 200 high, turned 35 left")
  .replace("Three: screen", "Three: screen, 600 in front of One");
const PLACES = { One: [0, 0], Two: [430, 0], Three: [860, 0] } as const;
const [, LEFT, RIGHT, TABLE] = TURNS as readonly [Turn, Turn, Turn, Turn];

/** The next pictures, until everything rests. */
function rest(surface: Surface): void {
  for (let k = 0; k < 60; k++) {
    const { goal, view } = surface;
    if (goal) {
      // The same as in a picture: it goes there in steps, and at the end it's that one.
      const share = k < 40 ? 0.3 : 1;
      const next: View = {
        x: view.x + (goal.x - view.x) * share,
        y: view.y + (goal.y - view.y) * share,
        zoom: view.zoom + (goal.zoom - view.zoom) * share,
      };
      [surface.view, surface.goal] = share === 1 ? [goal, undefined] : [next, goal];
    }
    surface.angle.step(16);
  }
}
/** Where one sees the corners of all pages. */
const seen = (surface: Surface, height = 0): Rect =>
  spanOf(
    surface.sheets.all.flatMap((sheet) => {
      const { x, y, wide, high } = rectOn(sheet);
      return [
        [x, y],
        [x + wide, y],
        [x + wide, y + high],
        [x, y + high],
      ].map((at) => {
        const [left, top] = surface.seen(at as unknown as Point, height);
        return { x: left, y: top, wide: 0, high: 0 };
      });
    }),
  );
function expectAllIn(surface: Surface): void {
  const { pane } = surface;
  for (const height of [0, 8]) {
    const { x, y, wide, high } = seen(surface, height);
    expect(Math.min(x, y)).toBeGreaterThan(-0.5);
    expect(x + wide).toBeLessThan(pane.wide + 0.5);
    expect(y + high).toBeLessThan(pane.high + 0.5);
  }
}

it("keeps the whole board in sight from each side, and ends exactly where it began", () => {
  const surface = surfaceWith(TEXT, PLACES);
  look(surface, "");
  rest(surface);
  const { view } = surface;
  for (const turn of [LEFT, RIGHT, TABLE, LEFT, TABLE]) {
    surface.turnTo(turn);
    rest(surface);
    expect(surface.camera).toBeDefined();
    expectAllIn(surface);
    expect(surface.view.zoom).toBeLessThanOrEqual(view.zoom);
  }
  surface.turnTo(FRONT);
  rest(surface);
  expect(surface.view).toBe(view);
});

it("does so with each picture of a turn, and for a hand that pulls", () => {
  const surface = surfaceWith(TEXT, PLACES);
  look(surface, "");
  rest(surface);
  const { view } = surface;
  surface.turnTo(LEFT);
  while (surface.angle.step(16)) {
    expectAllIn(surface);
  }
  for (let k = 0; k <= 40; k++) {
    surface.turnTo([28 - k * 2, 36 - k], true);
    expectAllIn(surface);
  }
  surface.turnTo(FRONT, true);
  expect(surface.view).toBe(view);
});

it("swings from one side to the other without coming nearer in between", () => {
  const surface = surfaceWith(TEXT, PLACES);
  look(surface, "");
  surface.turnTo(LEFT);
  rest(surface);
  const { zoom } = surface.view;
  surface.turnTo(RIGHT);
  while (surface.angle.step(16)) {
    expect(surface.view.zoom).toBeLessThan(zoom * 1.02);
    expectAllIn(surface);
  }
  expect(surface.view.zoom).toBeLessThan(zoom * 1.02);
  // Nothing is left of that, such as a view that somebody else could take for the one to come.
  expect(surface.ahead).toBeUndefined();
});

/** The corners of all boxes that are in this part of the window, and how high they stand. */
function cornersIn(surface: Surface, room: Rect): readonly (readonly [Point, height: High])[] {
  const { sheets, view } = surface;
  return sheets.all.flatMap((sheet) => {
    const { laid, place } = sheet;
    const { foot, thick } = heightsOn(laid);
    return laid.page.cells.flatMap(({ at, isBare }) => {
      const { x, y, ...size } = rectOf(laid.part, at);
      const own = { x: x + place[0], y: y + place[1], ...size };
      const height = highOn(sheets.all, sheet, at, (foot[at] ?? 0) + (thick[at] ?? 0), [
        laid.part,
        place,
      ]);
      const { camera, height: up } = through(surface.camera, view, height);
      const isGone = camera !== undefined && up * camera.rise > camera.most;
      const all = isBare || isGone ? [] : cornersOf(own);
      return all
        .filter((point) => holds(room, surface.seen(point, height), 1e-6))
        .map((point) => [point, height] as const);
    });
  });
}
/** Turns it from here to there. Says how many corners there were to see. */
function expectSame(surface: Surface, rooms: readonly Rect[], turns: readonly Turn[]): number {
  const { zoom } = surface.view;
  const held = rooms.map((room) => cornersIn(surface, room));
  for (const turn of turns) {
    surface.turnTo(turn, true);
    expect(surface.view.zoom).toBeLessThanOrEqual(zoom * 1.000001);
    const outside = rooms.map((room, at) =>
      (held[at] ?? []).filter(([point, height]) => !holds(room, surface.seen(point, height), 0.2)),
    );
    expect(outside, `from ${turn.join()}`).toEqual(rooms.map(() => []));
  }
  return held.flat().length;
}
it("keeps clear of the bar what was clear of it, and in the window what was only in the window", () => {
  const dice = new Dice(31);
  let count = 0;
  for (let k = 0; k < 90; k++) {
    const surface = surfaceWith(k % 3 === 0 ? DEEP : TEXT, PLACES);
    const { wide, high } = surface.pane;
    const rooms = [clearIn(surface.pane), { x: 0, y: 0, wide, high }];
    const [x, y] = [dice.from(-200, 1450), dice.from(-100, 950)];
    surface.view = { x, y, zoom: dice.from(0.3, 2.5) };
    const any = within([dice.from(-50, 50), dice.from(-50, 50)]);
    count += expectSame(surface, rooms, [RIGHT, TABLE, any, LEFT]);
    // Somebody pushes the board from there. So the next turn begins with whatever they see from that side.
    surface.view = { ...surface.view, x: surface.view.x + dice.from(-90, 90) };
    count += expectSame(surface, rooms, [TABLE, RIGHT, LEFT]);
  }
  expect(count).toBeGreaterThan(2000);
});

it("keeps two boxes in sight that stand turned side by side, and goes no further away than that takes", () => {
  const text =
    "Pair: row, 620 x 130\n  A: 290 x 110, turned 80 left\n  B: 290 x 110, turned 80 left\n";
  for (const turn of [LEFT, RIGHT]) {
    const surface = surfaceWith(text);
    // They are clear of all bars, and stay so.
    const room = clearIn(surface.pane);
    surface.view = { x: 310, y: 65, zoom: 2 };
    expect(expectSame(surface, [room], [turn])).toBe(12);
    expect(surface.view.zoom, turn.join()).toBeLessThan(1.95);
    // A higher edge is the outermost thing: from the left that of the second box, and from the right that of the first one.
    const all = { x: -1e4, y: -1e4, wide: 2e4, high: 2e4 };
    const across = cornersIn(surface, all).map(([point, up]) => surface.seen(point, up)[0]);
    const [from, to] = [Math.min(...across), Math.max(...across)];
    expect(turn === LEFT ? to - end(room, 0) : from - room.x, turn.join()).toBeCloseTo(0, 1);
  }
});

it("makes no room for what has gone past the eye", () => {
  // Both boards are the same but for one page. The eye is right below that one, so nobody sees it from here.
  const [all, others] = [DEEP, DEEP.slice(0, DEEP.indexOf("Three"))].map((text) => {
    const surface = surfaceWith(text, PLACES);
    surface.turnTo(LEFT, true);
    surface.view = { x: 1467, y: 772, zoom: 2.4 };
    return [RIGHT, TABLE, LEFT].map((turn) => {
      surface.turnTo(turn, true);
      return surface.view;
    });
  });
  expect(all).toEqual(others);
});

it("shows the whole board from the side as if somebody had looked at it from the front first", () => {
  const [one, two] = [surfaceWith(TEXT, PLACES), surfaceWith(TEXT, PLACES)];
  look(one, "");
  rest(one);
  one.turnTo(LEFT);
  rest(one);
  two.view = { x: 5000, y: 200, zoom: 0.3 };
  two.turnTo(LEFT);
  rest(two);
  look(two, "");
  rest(two);
  expect(two.view.zoom).toBeCloseTo(one.view.zoom, 6);
  expect(two.view.x).toBeCloseTo(one.view.x, 3);
  expectAllIn(two);
});

it("begins anew once somebody has pushed the board, and gets no smaller with each round", () => {
  const surface = surfaceWith(TEXT, PLACES);
  look(surface, "");
  rest(surface);
  const { zoom } = surface.view;
  for (let round = 0; round < 6; round++) {
    surface.turnTo(round % 2 === 0 ? LEFT : RIGHT);
    rest(surface);
    surface.view = { ...surface.view, x: surface.view.x + 3 };
    const own = surface.view;
    // The first small turn doesn't jump.
    const turn = surface.angle.at;
    surface.turnTo([turn[0], turn[1] - 0.1], true);
    expect(Math.abs(surface.view.zoom / own.zoom - 1)).toBeLessThan(0.02);
    surface.turnTo(FRONT);
    rest(surface);
    expectAllIn(surface);
  }
  expect(surface.view.zoom).toBeGreaterThan(zoom * 0.9);
});

it("takes it for no move of one's own when the editor opens, and the view makes room for that", () => {
  const surface = surfaceWith(TEXT, PLACES);
  look(surface, "");
  rest(surface);
  const { view, pane } = surface;
  const open = { ...pane, left: 290 };
  surface.turnTo(LEFT);
  rest(surface);
  const { view: aside } = surface;
  surface.angle.stay(() => {
    surface.pane = open;
    surface.goTo({ ...aside, x: aside.x - 90 });
  });
  rest(surface);
  expect(surface.view.x).toBe(aside.x - 90);
  surface.turnTo(RIGHT);
  // It can also close while the board turns.
  surface.angle.step(16);
  surface.angle.stay(() => {
    surface.pane = { ...pane };
  });
  rest(surface);
  expectAllIn(surface);
  surface.turnTo(LEFT);
  rest(surface);
  expect(surface.view.zoom).toBeCloseTo(aside.zoom, 6);
  surface.turnTo(FRONT);
  rest(surface);
  expect(surface.view).toBe(view);
  // From the front, the next look begins with it. So what it doesn't cover stays clear of it from each side.
  surface.angle.stay(() => {
    surface.pane = open;
  });
  expect(expectSame(surface, [clearIn(open)], [LEFT, RIGHT, TABLE])).toBeGreaterThan(20);
});

it("flies on when somebody turns the board while the view is on its way", () => {
  const surface = surfaceWith(TEXT, PLACES);
  surface.view = { x: 3000, y: 200, zoom: 0.5 };
  look(surface, "");
  surface.turnTo(LEFT);
  rest(surface);
  expect(surface.goal).toBeUndefined();
  expectAllIn(surface);
  surface.turnTo(FRONT);
  rest(surface);
  const other = surfaceWith(TEXT, PLACES);
  look(other, "");
  rest(other);
  expect(surface.view).toEqual(other.view);
});
