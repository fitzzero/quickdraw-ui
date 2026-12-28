// Where one sees something from the side. It's as high above the board as the painter draws it.
import { expect, it } from "vitest";
import type { Rect } from "#board/rect";
import { type Turn, TURNS } from "#board/turn";
import { STEP } from "#engine/heights";
import { spanAside } from "#web/board/aim-aside";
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
      Object.values(heights).map((high, k) => spanAside(surface, flat[k] as Rect, high)),
    );
  }
  expect(whereSeen(surface, "Page.List: loading")).toBeUndefined();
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
      spanAside(surface, words, LIST),
      spanAside(surface, line, 0),
    ]);
  }
  surface.pick(undefined);
  expect(linesSeen(surface)).toEqual([]);
});
