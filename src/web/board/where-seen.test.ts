// Where one sees something from the side. It's as high above the board as the painter draws it.
import { expect, it } from "vitest";
import type { Rect } from "#board/rect";
import { type Turn, TURNS } from "#board/turn";
import { STEP } from "#engine/heights";
import { rectSeen } from "#web/board/lifted";
import { surfaceWith } from "#web/board/fixture";
import type { Surface } from "#web/board/surface";
import { cornerSeen, linesSeen, whereSeen } from "#web/board/where-seen";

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
