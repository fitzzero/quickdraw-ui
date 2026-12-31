// Where an open bubble stands: beside its box as one sees that from here, in the window, and over nothing that one reads.
import { beforeEach, expect, it, vi } from "vitest";
import { common, end, type Point, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { spotFor } from "#board/spot";
import { FRONT, type Tilt, type Turn, TURNS } from "#board/turn";
import { rectOnPane } from "#board/view";
import type { Bubble } from "#web/board/bubble";
import { surfaceWith } from "#web/board/fixture";
import { faceOf, rectSeen } from "#web/board/lifted";
import { Stands } from "#web/board/stands";
import type { Surface } from "#web/board/surface";
import { takenIn, TITLE } from "#web/board/taken";
import { seenRect, whereSeen } from "#web/board/where-seen";

const TEXT = `Lesson: screen, 390 x 844
  Head: 64 high
  Day: field "Which day?"
  Save: button "Save"
  List: rest
    Row: 90 high
Lessons: screen, 390 x 844, 200 in front of Lesson
  Card: 120 high
  Foot: rest, row
    Sure: button "Sure"
`;
/** All faces of the die but the front. */
const SIDES = TURNS.slice(1);
/** All boxes in which there is nothing else. */
const LEAVES = [
  ...["Lesson.Head", "Lesson.Day", "Lesson.Save", "Lesson.List.Row"],
  ...["Lessons.Card", "Lessons.Foot.Sure"],
];
const nothing = (): void => {};
// All of it still does what it does. But one can ask which place was found.
vi.mock("#board/spot", { spy: true });
/** As much of a bubble as its place asks for. */
function bubbleOn(on: string): Bubble {
  const one = {
    at: undefined as Point | undefined,
    own: { x: 0, y: 0, wide: 264, high: 105 },
    ...{ said: { on }, hasBubble: true, measure: nothing },
    stand([x, y]: Point): void {
      one.own = { ...one.own, x, y };
    },
  };
  return one as unknown as Bubble;
}
interface Asked {
  readonly surface: Surface;
  readonly all: readonly Bubble[];
  /** One picture. */
  readonly place: () => void;
  /** How often they have looked around for a place. */
  readonly looks: () => number;
}
const board = (...on: readonly string[]): Asked =>
  boardWith(surfaceWith(TEXT, { Lesson: [0, 0], Lessons: [900, 0] }), on);
function boardWith(
  surface: Surface,
  on: readonly string[],
  signs: readonly HTMLElement[] = [],
): Asked {
  surface.view = { x: 640, y: 420, zoom: 0.7 };
  let looked = 0;
  surface.die = () => {
    looked++;
    return { x: 1290, y: 700, wide: 100, high: 130 };
  };
  const [stands, all] = [new Stands(surface, signs, nothing), on.map(bubbleOn)];
  const place = (): void => stands.place(all, undefined, Number.POSITIVE_INFINITY, false);
  return { surface, all, place, looks: () => looked };
}
const between = (one: Rect, two: Rect): number =>
  Math.hypot(
    Math.max(0, one.x - end(two, 0), two.x - end(one, 0)),
    Math.max(0, one.y - end(two, 1), two.y - end(one, 1)),
  );
/** How far the corners of one are from those of the other one. */
const apart = (one: Rect, two: Rect): number =>
  Math.max(
    ...[one.x - two.x, one.y - two.y, end(one, 0) - end(two, 0), end(one, 1) - end(two, 1)].map(
      (far) => Math.abs(far),
    ),
  );
const nearest = (all: readonly Rect[], box: Rect): number =>
  Math.min(...all.map((one) => apart(one, box)));
const isIn = ({ x, y, wide, high }: Rect, { pane }: Surface): boolean =>
  x >= 8 && y >= 0 && x + wide <= pane.wide - 8 && y + high <= pane.high - pane.bottom;

beforeEach(() => {
  vi.stubGlobal("window", globalThis);
});

it("stands beside its box from each side, and covers nothing that one reads there", () => {
  const boxes = ["Lesson.Day", "Lesson.List.Row", "Lessons.Foot.Sure"];
  const { surface, all, place } = board(...boxes);
  for (const turn of [FRONT, ...TURNS]) {
    surface.turnTo(turn, true);
    place();
    const { things } = takenIn(surface, { x: 0, y: 0, wide: 1400, high: 900 }, []);
    expect(things.length).toBeGreaterThan(8);
    const seen = LEAVES.map((path) => whereSeen(surface, path) as Rect);
    for (const [k, box] of seen.entries()) {
      // Each box is one of those things, where one sees it from here.
      expect(nearest(things, box), `${LEAVES[k]} from ${turn.join()}`).toBeLessThan(0.01);
    }
    for (const { own, said } of all) {
      const where = `${said.on} from ${turn.join()}`;
      expect(Math.max(...seen.map((box) => common(box, own))), where).toBe(0);
      expect(isIn(own, surface), where).toBe(true);
      expect(between(own, whereSeen(surface, said.on) as Rect), where).toBeLessThan(200);
      expect(Math.max(...things.map((thing) => common(thing, own))), where).toBe(0);
    }
    const [one, two, three] = all.map(({ own }) => own) as [Rect, Rect, Rect];
    expect(common(one, two) + common(two, three) + common(one, three)).toBe(0);
  }
});

it("stands beside a box also on a page that stands turned, and covers nothing on that", () => {
  // On that page, there is a box that is turned further.
  const text = `Map: 500 x 700, turned 40 left
  Sea: 64 high
  Isle: 300 x 300, turned 30 right
    Bay: 90 high
    Land: button "Land"
  Foot: 90 high
`;
  const leaves = ["Map.Sea", "Map.Isle.Bay", "Map.Isle.Land", "Map.Foot"];
  const { surface, all, place } = boardWith(surfaceWith(text, { Map: [400, 50] }), [
    "Map.Isle.Land",
    "Map.Foot",
  ]);
  for (const turn of TURNS) {
    surface.turnTo(turn, true);
    place();
    const { things, pages } = takenIn(surface, { x: 0, y: 0, wide: 1400, high: 900 }, []);
    const seen = leaves.map((path) => whereSeen(surface, path) as Rect);
    for (const [k, box] of seen.entries()) {
      expect(nearest(things, box), `${leaves[k]} from ${turn.join()}`).toBeLessThan(0.01);
    }
    // The lower face of the page, right on the board where its lower edge is.
    const [flat, { on }] = [seenRect(surface, "Map"), faceOf(surface, "Map") as { on: Tilt }];
    const lower = rectSeen(
      surface,
      rectOnPane(surface.view, surface.pane, flat as Rect),
      surface.camera ? { on, height: 0 } : 0,
    );
    expect(nearest(pages, lower), turn.join()).toBeLessThan(0.01);
    for (const { own, said } of all) {
      const where = `${said.on} from ${turn.join()}`;
      expect(Math.max(...things.map((thing) => common(thing, own))), where).toBe(0);
      expect(isIn(own, surface), where).toBe(true);
      expect(between(own, whereSeen(surface, said.on) as Rect), where).toBeLessThan(200);
    }
  }
});

/** From -175 to 175 degrees. */
const ANGLES = Array.from({ length: 71 }, (_, k) => k * 5 - 175).filter((degrees) => degrees !== 0);
const turnedBy = (degrees: number): string =>
  `turned ${Math.abs(degrees)} ${degrees > 0 ? "left" : "right"}`;
const mapOf = (degrees: number, more = ""): string =>
  `Map: 500 x 700, ${turnedBy(degrees)}\n  Sea: 64 high\n  Land: button "Land"\n${more}`;
it.each([
  { on: ["Map", "Map.Sea", "Map.Land"], most: 60, moreOf: () => "" },
  {
    // Here the page is full, so there is less room beside these.
    ...{ on: ["Map.Isle", "Map.Isle.Bay"], most: 200 },
    moreOf: (degrees: number) =>
      `  Isle: 300 x 300, ${turnedBy((degrees * 7) % 180)}\n    Bay: button "Bay"\n`,
  },
])("stands beside $on however far the page is turned, right where it has found room", (asked) => {
  const sign = { x: 1330, y: 90, wide: 40, high: 40 };
  const { x: offsetLeft, y: offsetTop, wide: offsetWidth, high: offsetHeight } = sign;
  const signs = [{ offsetLeft, offsetTop, offsetWidth, offsetHeight }] as HTMLElement[];
  for (const degrees of ANGLES) {
    const text = mapOf(degrees, asked.moreOf(degrees));
    const surface = surfaceWith(text, { Map: [400, 50] });
    for (const [on, turn] of asked.on.flatMap((one) => SIDES.map((side) => [one, side] as const))) {
      const { all, place } = boardWith(surface, [on], signs);
      surface.turnTo(turn, true);
      place();
      const { own } = all[0] as Bubble;
      const where = `${on} from ${turn.join()} on ${text}`;
      const [x, y] = (vi.mocked(spotFor).mock.results.at(-1) as { value: Point }).value;
      expect(Math.hypot(own.x - x, own.y - y), where).toBeLessThan(0.001);
      expect(between(own, whereSeen(surface, on) as Rect), where).toBeLessThan(asked.most);
      expect(common(own, surface.die() as Rect) + common(own, sign), where).toBe(0);
      expect(isIn(own, surface), where).toBe(true);
    }
  }
});

it("goes along beside a turned box as well while the board turns, and never far at once", () => {
  for (const degrees of ANGLES.filter((_, k) => k % 3 === 0)) {
    const surface = surfaceWith(mapOf(degrees), { Map: [400, 50] });
    const { all, place } = boardWith(surface, ["Map.Land"]);
    const [one] = all as [Bubble];
    place();
    for (const turn of [...SIDES, FRONT]) {
      surface.turnTo(turn);
      let { x, y } = one.own;
      while (surface.angle.step(16) && !surface.angle.isAtRest) {
        place();
        const { own } = one;
        const where = `${degrees} on the way to ${turn.join()}`;
        // That of a box that lies flat goes up to 84 pixels in one of these pictures.
        expect(Math.hypot(own.x - x, own.y - y), where).toBeLessThan(150);
        [x, y] = [own.x, own.y];
      }
      // Now it looks around. It keeps its place, unless another one is a lot nearer.
      place();
      const far = between(one.own, whereSeen(surface, "Map.Land") as Rect);
      expect(far, `${degrees} from ${turn.join()}`).toBeLessThan(120);
    }
  }
});

it("knows a floating page where one sees it, and its name where that lies on the board", () => {
  const surface = surfaceWith(
    "Low: 300 x 300\nHigh: 300 x 300, 900 in front of Low\n  Card: 90 high\n",
    { Low: [0, 0], High: [400, 0] },
  );
  surface.turnTo(TURNS[1] as Turn, true);
  /** What it knows once this point of the board is in the middle of the window. */
  const knownAt = (x: number, y: number) => {
    surface.view = { x, y, zoom: 1 };
    const { pages, things } = takenIn(surface, { x: 0, y: 0, wide: 1400, high: 900 }, []);
    const seenAt = (rect: Rect, height: number): Rect =>
      rectSeen(surface, rectOnPane(surface.view, surface.pane, rect), height);
    const page = { x: 400, y: 0, wide: 300, high: 300 };
    return {
      // It begins so far above the other one, which is a slab itself.
      page: nearest(pages, seenAt(page, 908)) < 0.01,
      card: nearest(things, whereSeen(surface, "High.Card") as Rect) < 0.01,
      name: nearest(things, seenAt({ ...page, y: -TITLE, high: TITLE }, 0)) < 0.01,
    };
  };
  // From the left, it's far to the right of its own place on the board.
  expect(knownAt(1500, 600)).toEqual({ page: true, card: true, name: false });
  expect(knownAt(300, 0)).toEqual({ page: false, card: false, name: true });
});

it("covers no box also where it has to stand on a page, on 40 pages from each side", () => {
  const dice = new Dice(7);
  for (let k = 0; k < 40; k++) {
    const paths: string[] = [];
    const rows = [0, 1, 2].map((row) => {
      const own = Array.from({ length: 1 + dice.below(3) }, (_, at) => {
        paths.push(`Page.Row ${row}.Do ${row}${at}`);
        const size = `${60 + dice.below(120)} x ${30 + dice.below(80)}`;
        return `    Do ${row}${at}: ${dice.pick([size, 'button "Go on"'])}\n`;
      });
      return `  Row ${row}: rest, row\n${own.join("")}`;
    });
    const surface = surfaceWith(`Page: screen, 1300 x 780\n${rows.join("")}`, { Page: [0, 0] });
    const [stands, one] = [new Stands(surface, [], nothing), bubbleOn(dice.pick(paths))];
    for (const turn of TURNS) {
      // The page fills the window, so there is no room beside it.
      surface.turnTo(turn, true);
      surface.view = { x: 650, y: 390, zoom: 1.2 };
      stands.place([one], undefined, Number.POSITIVE_INFINITY, false);
      const seen = paths.map((path) => whereSeen(surface, path) as Rect);
      const where = `${k}: ${one.said.on} from ${turn.join()}`;
      expect(Math.max(...seen.map((box) => common(box, one.own))), where).toBe(0);
      expect(isIn(one.own, surface), where).toBe(true);
    }
  }
});

it("goes along while the board turns, and looks around once that has come to rest", () => {
  const { surface, all, place, looks } = board("Lesson.Day");
  const [one] = all as [Bubble];
  place();
  expect(looks()).toBe(1);
  place();
  expect(looks()).toBe(1);
  for (const turn of [TURNS[1], TURNS[3], TURNS[2], FRONT]) {
    const [before, { at }] = [looks(), one];
    surface.turnTo(turn ?? FRONT);
    const way: string[] = [];
    while (surface.angle.step(50) && !surface.angle.isAtRest) {
      place();
      // It's still at the same point of the board, and that is somewhere else in the window now.
      expect(one.at).toBe(at);
      expect(isIn(one.own, surface)).toBe(true);
      way.push(`${one.own.x} ${one.own.y}`);
    }
    expect(new Set(way).size).toBeGreaterThan(5);
    expect(looks()).toBe(before);
    place();
    expect(looks()).toBe(before + 1);
  }
});

it("stays at its point of the board while a hand pulls that, and looks around once it lets go", () => {
  const { surface, all, place, looks } = board("Lesson.Day");
  const [one] = all as [Bubble];
  place();
  const { at } = one;
  for (const turn of [
    [4, 6],
    [9, 14],
    [20, 30],
  ] as const) {
    surface.turnTo(turn, true);
    place();
    expect([one.at, looks()]).toEqual([at, 1]);
  }
  // Now it's at one of the faces, and nothing else has changed since.
  surface.turnTo(TURNS[1] ?? FRONT, true);
  place();
  const { view } = surface;
  expect(looks()).toBe(2);
  surface.turnTo(TURNS[2] ?? FRONT, true);
  surface.view = view;
  place();
  expect(looks()).toBe(3);
});

it("stays on the side to which its box has gone, also when that is behind whoever looks", () => {
  const { surface, all, place } = board("Lesson.Day");
  const [one] = all as [Bubble];
  // Like a table, the board goes on below whoever looks at it.
  surface.turnTo(TURNS[3] ?? FRONT, true);
  place();
  const { y: before } = one.own;
  const lowest = surface.pane.high - surface.pane.bottom - one.own.high;
  expect(before).toBeLessThan(lowest);
  let last = before;
  for (let k = 0; k < 60; k++) {
    // The wheel goes on and on, and pushes the page out of the window at the bottom.
    surface.push({ ...surface.view, y: surface.view.y - 100 });
    place();
    expect(one.own.y, `after ${k}`).toBeGreaterThanOrEqual(last - 1);
    last = one.own.y;
  }
  expect(last).toBe(lowest);
});
