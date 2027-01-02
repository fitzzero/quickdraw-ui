// Where one sees something from the side. It's as high above the board as the painter draws it.
import { expect, it } from "vitest";
import { cornersOf } from "#board/keep";
import { type Point, type Rect, spanOf } from "#board/rect";
import { standsAt, type Turn, TURNS } from "#board/turn";
import { APART, STEP } from "#engine/heights";
import { faceOf, heightAt, levelBeside, rectSeen } from "#web/board/lifted";
import { surfaceWith } from "#web/board/fixture";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import {
  boxSeen,
  cornerSeen,
  linesSeen,
  placeSeen,
  seenRect,
  whereSeen,
} from "#web/board/where-seen";

const TEXT = `Page: screen, 390 x 844
  Head: 64 high
  List: rest
    Row: 60 high, only in filled
    Hint: 60 high, only in empty
  Me: 60 high, only in signed in
`;
/** As high above the board as the upper face of a list, and of a page. */
const [LIST, PAGE] = [STEP + 8, 8];
/** All of the page is in the middle of the window, from wherever one looks. */
function lookFrom(surface: Surface, turn: Turn): void {
  surface.turnTo(turn, true);
  surface.view = { x: 195, y: 422, zoom: 1 };
}
const only = (rects: readonly (Rect | undefined)[]): readonly Rect[] =>
  rects.flatMap((rect) => rect ?? []);

it("finds the word for a state on its box, and that of a page beside the name", () => {
  const surface = surfaceWith(TEXT);
  lookFrom(surface, [0, 0]);
  const heights = { Page: PAGE, "Page.List": LIST, "Page.List: empty": LIST, "Page: signed in": 0 };
  const names = Object.keys(heights);
  const flat = only(names.map((name) => whereSeen(surface, name)));
  expect(flat).toHaveLength(names.length);
  for (const turn of TURNS.slice(1)) {
    lookFrom(surface, turn);
    expect(names.map((name) => whereSeen(surface, name))).toEqual(
      Object.values(heights).map((high, k) => rectSeen(surface, flat[k] as Rect, high)),
    );
  }
  expect(whereSeen(surface, "Page.List: loading")).toBeUndefined();
});

it("finds whatever is on a page that lies below the board, or floats above it", () => {
  const surface = surfaceWith(
    `${TEXT}Low: 300 x 200, 90 behind Page
  In: 60 high
High: 300 x 200, in front of Page
  In: 60 high
`,
    { Page: [0, 0], Low: [430, 0], High: [430, 240] },
  );
  lookFrom(surface, [0, 0]);
  /** So high is the highest on the first page: a row in its list. */
  const top = STEP * 2 + 8;
  const heights = {
    // What stands on it is still so far below the board.
    ...{ "Low.In": -90, Low: -90 - STEP },
    ...{ High: top + APART + 8, "High.In": top + APART + 8 + STEP },
  };
  const names = Object.keys(heights);
  const flat = only(names.map((name) => whereSeen(surface, name)));
  for (const turn of TURNS.slice(1)) {
    lookFrom(surface, turn);
    expect(names.map((name) => whereSeen(surface, name))).toEqual(
      Object.values(heights).map((high, k) => rectSeen(surface, flat[k] as Rect, high)),
    );
  }
  // The same for a point of the board, wherever a pin stands on it.
  expect(heightAt(surface, [580, 40])).toBe(heights["Low.In"]);
  expect(heightAt(surface, [580, 430])).toBe(heights.High);
  expect(heightAt(surface, [1000, 10])).toBe(0);
});

/** Around which line something is turned, how high its lower side is there, and how far it's turned to the left. */
type Line = readonly [middle: number, foot: number, degrees: number];
/** Where a point of the board really is that is so high on something turned, or on something turned that stands on another. */
function placeOf([x, y]: Point, height: number, lines: readonly Line[]): readonly [Point, number] {
  return lines.reduce<readonly [Point, number]>(
    ([[left], up], [middle, foot, degrees]) => {
      const [sine, cosine] = [Math.sin, Math.cos].map((of) => of((degrees * Math.PI) / 180)) as [
        number,
        number,
      ];
      const beside = left - middle;
      return [[middle + beside * cosine - up * sine, y], foot + beside * sine + up * cosine];
    },
    [[x, y], height],
  );
}
it("finds whatever is on a box that stands turned, where that has taken it", () => {
  const surface = surfaceWith(
    `Page: screen, 390 x 844, turned 40 right
  Head: 64 high
  Card: 200 x 200, turned 30 left
    In: 60 high
Back: 300 x 200, turned 180 left
`,
    { Page: [0, 0], Back: [430, 0] },
  );
  const { x, wide } = seenRect(surface, "Page.Card") as Rect;
  // The lower edge of each is where it would lie flat. So its middle is as much higher as half of it reaches down.
  const page: Line = [195, Math.ceil(195 * Math.sin((40 * Math.PI) / 180)), -40];
  const card: Line = [x + wide / 2, STEP + 100 * Math.sin(Math.PI / 6), 30];
  const all: readonly (readonly [path: string, height: number, ...lines: Line[]])[] = [
    ["Page", 8, page],
    ["Page.Head", STEP + 8, page],
    ["Page.Card", 8, card, page],
    ["Page.Card.In", STEP + 8, card, page],
    // One sees it from behind. There, its lower side is the upper one.
    ["Back", 0, [580, 8, 180]],
  ];
  for (const turn of TURNS.slice(1)) {
    lookFrom(surface, turn);
    for (const [path, height, ...lines] of all) {
      const corners = cornersOf(seenRect(surface, path) as Rect).map((corner) =>
        surface.seen(...placeOf(corner, height, lines)),
      );
      const span = spanOf(corners.map(([left, top]) => ({ x: left, y: top, wide: 0, high: 0 })));
      const where = `${path} from ${turn.join()}`;
      const near = (seen: Rect | undefined): void => {
        for (const side of ["x", "y", "wide", "high"] as const) {
          expect(seen?.[side], `${side} of ${where}`).toBeCloseTo(span[side], 6);
        }
      };
      near(whereSeen(surface, path));
      near(boxSeen(surface, path)?.rect);
      // Its pins stand at the upper right corner, wherever that is now.
      const [pin, corner] = [cornerSeen(surface, path), corners[1]] as [Point, Point];
      expect(Math.hypot(pin[0] - corner[0], pin[1] - corner[1]), where).toBeLessThan(1e-6);
    }
  }
  // From the front, nothing is turned.
  lookFrom(surface, [0, 0]);
  expect(whereSeen(surface, "Page")).toMatchObject({ wide: 390, high: 844 });
});

it("says how high the middle of a box is, also halfway through a turn", () => {
  const surface = surfaceWith(
    `Page: screen, 390 x 844, turned 40 right
  Head: 64 high
  Card: 200 x 200, turned 25 left
    Land: button "Land"
`,
    { Page: [300, -80] },
  );
  // It's still on its way to there.
  (surface.sheetNamed("Page") as Sheet).at = [370, -40];
  for (const turn of [...TURNS, [9, 14], [-20, 5]] as const) {
    surface.turnTo(turn as Turn, true);
    surface.view = { x: 440, y: 300, zoom: 1.2 };
    for (const path of ["Page", "Page.Head", "Page.Card", "Page.Card.Land"]) {
      const { x, y, wide } = seenRect(surface, path) as Rect;
      const [middle, high] = [x + wide / 2, faceOf(surface, path)];
      // There it really is, so high above the board. Through the camera of its box, one sees it at the same point.
      const [left] = standsAt(middle, high, surface.camera?.open ?? 0);
      const [one, two] = [
        surface.seen([middle, y], high),
        surface.seen([left, y], levelBeside(surface, path)),
      ];
      const where = `${path} from ${turn.join()}`;
      expect(Math.hypot(one[0] - two[0], one[1] - two[1]), where).toBeLessThan(1e-6);
    }
  }
  // Nobody finds this one, so there is nothing but the board.
  expect(levelBeside(surface, "Page.Nowhere")).toBe(0);
});

it("finds a box also for whoever looks right along it, wherever it's going to be a moment later", () => {
  const surface = surfaceWith(`Page: 400 x 400, turned 50 left
  Card: 200 x 200
`);
  surface.turnTo([0, -40], true);
  // The view moves to the side, one pixel after the other. In between, one looks along the page, and then at its back.
  const places = Array.from({ length: 160 }, (_, k) => {
    surface.view = { x: k, y: 200, zoom: 1 };
    const { x, wide } = whereSeen(surface, "Page.Card") as Rect;
    return x + wide / 2;
  });
  const steps = places.slice(1).map((x, k) => Math.abs(x - (places[k] ?? 0)));
  // Then it's as far above the back as it stands out from the front. That's its only leap.
  expect(Math.max(...steps)).toBeLessThan(50);
  expect(steps.filter((step) => step > 2)).toHaveLength(1);
});

it("says how something else lies right on a page, from wherever one looks and however that stands", () => {
  const surface = surfaceWith(
    `Flat: screen, 390 x 844
Page: screen, 390 x 844, turned 40 right, 90 in front of Flat
Back: screen, 390 x 844, turned 160 left
`,
    { Flat: [0, 0], Page: [430, 0], Back: [860, 0] },
  );
  lookFrom(surface, [0, 0]);
  expect(placeSeen(surface, "Page")).not.toHaveProperty("turned");
  for (const turn of [...TURNS.slice(1), [12, -9]] as const) {
    for (const name of ["Flat", "Page", "Back"]) {
      surface.turnTo(turn as Turn, true);
      surface.view = { x: 600, y: 400, zoom: 0.6 };
      const { turned = "", ...rect } = placeSeen(surface, name) ?? { x: 0, y: 0, wide: 0, high: 0 };
      const { corners = [] } = boxSeen(surface, name) ?? {};
      for (const [k, corner] of cornersOf(rect).entries()) {
        const [x = 0, y = 0] = corners[k] ?? [];
        const [left, top] = movedBy(turned, corner);
        expect(Math.hypot(left - x, top - y), `${name} from ${turn.join()}`).toBeLessThan(1e-6);
      }
    }
  }
});
/** What a browser does with these three words of CSS: move there, turn and move back. The last one counts first. */
function movedBy(words: string, [x, y]: Point): Point {
  const all = /^translate\((.*)px, (.*)px\) matrix3d\((.*)\) translate\((.*)px, (.*)px\)$/.exec(
    words,
  );
  const [toX = 0, toY = 0, , backX = 0, backY = 0] = (all ?? []).slice(1).map(Number);
  const by = (all?.[3] ?? "").split(",").map(Number);
  const [a, b] = [x + backX, y + backY];
  const at = (row: number): number =>
    (by[row] ?? 0) * a + (by[row + 4] ?? 0) * b + (by[row + 12] ?? 0);
  return [toX + at(0) / at(3), toY + at(1) / at(3)];
}

it("finds a sentence, which lies on the board", () => {
  const surface = surfaceWith(TEXT, {}, [{ id: "one", says: "1 Buy", at: [450, 0] }]);
  lookFrom(surface, [0, 0]);
  const flat = whereSeen(surface, '"one') as Rect;
  for (const turn of TURNS.slice(1)) {
    lookFrom(surface, turn);
    expect(whereSeen(surface, '"one')).toEqual(rectSeen(surface, flat, 0));
  }
});

it("finds the word for a state from as far away as one still reads it", () => {
  // With another page far away from it, a lot has to fit in.
  const surface = surfaceWith(`${TEXT}Next: screen, 390 x 844\n`, {
    Page: [0, 0],
    Next: [1500, 0],
  });
  for (const turn of TURNS.slice(1)) {
    surface.turnTo([0, 0], true);
    surface.view = { x: 945, y: 422, zoom: 0.7 };
    expect(whereSeen(surface, "Page.List: empty")).toBeDefined();
    surface.turnTo(turn, true);
    // All of it is smaller, but only because more has to fit in. The words are as large as they were.
    expect(surface.view.zoom).toBeLessThan(0.65);
    expect(whereSeen(surface, "Page.List: empty"), `from ${turn.join()}`).toBeDefined();
  }
});

it("finds the corner of a box, where its pins stand", () => {
  const surface = surfaceWith(TEXT);
  lookFrom(surface, [0, 0]);
  const { x, y, wide } = whereSeen(surface, "Page.List") as Rect;
  expect(cornerSeen(surface, "Page.List")).toEqual([x + wide, y]);
  for (const turn of TURNS.slice(1)) {
    lookFrom(surface, turn);
    expect(cornerSeen(surface, "Page.List")).toEqual(
      surface.angle.seenIn(surface.pane, [x + wide, y], LIST),
    );
  }
  // Nobody sees that one now.
  expect(cornerSeen(surface, "Page.List.Hint")).toBeUndefined();
});

it("knows what stands right above a selected box, so that its bar lies over none of that", () => {
  const surface = surfaceWith(TEXT);
  lookFrom(surface, [0, 0]);
  surface.pick("Page.List.Row");
  // The words at the corner of the list, and the line above the page.
  const [words, line, ...others] = linesSeen(surface) as [Rect, Rect];
  expect(others).toEqual([]);
  for (const turn of TURNS.slice(1)) {
    lookFrom(surface, turn);
    expect(linesSeen(surface)).toEqual([
      rectSeen(surface, words, LIST),
      rectSeen(surface, line, 0),
    ]);
  }
  surface.pick(undefined);
  expect(linesSeen(surface)).toEqual([]);
});
