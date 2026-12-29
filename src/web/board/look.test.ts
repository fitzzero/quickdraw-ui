import { expect, it } from "vitest";
import { anyBoard, type Board } from "#board/boards";
import { MEANS, widths } from "#board/fixture";
import { common, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import { onPane, type Pane, rectOnPane, type View } from "#board/view";
import { look, lookFirst, rowsOn } from "#web/board/look";
import { rectOn } from "#web/board/sheets";
import { Surface } from "#web/board/surface";

const DESK: Pane = { wide: 1440, high: 900, top: 46, bottom: 78, side: 24 };
const PHONE: Pane = { wide: 390, high: 780, top: 38, bottom: 72, side: 10 };

interface Placed {
  readonly pages: readonly (Rect & { readonly name: string })[];
  readonly words: readonly { readonly says: string; readonly at: readonly [number, number] }[];
}
function surfaceWith({ pages, words }: Placed, pane: Pane): Surface {
  const text = pages.map(({ name, wide, high }) => `${name}: screen, ${wide} x ${high}\n`);
  const places = Object.fromEntries(pages.map(({ name, x, y }) => [name, [x, y] as const]));
  const notes = words.map((one, k) => ({ ...one, id: `n${k}` }));
  const room = new Room({ n: 0, text: text.join("\n"), beside: { places, notes } }, () => 0);
  const nothing = (): void => {};
  const surface = new Surface(
    {
      page: "mine",
      follow: (heard) => {
        heard(room.start());
        return nothing;
      },
      send: () => Promise.resolve({ wrong: [] }),
      hand: nothing,
      hands: () => nothing,
    },
    { ...MEANS, wideOf: widths },
    { wake: nothing, refresh: nothing, follow: nothing, say: nothing },
  );
  surface.pane = pane;
  surface.strokes.open();
  return surface;
}
const SAYS = ["1 The way in\nand what can go wrong", "Chats", "What only admins see", "Later"];
/** Random pages, and beside them the headings that people write. */
const placed = ({ pages, words }: Board): Placed => ({
  pages,
  words: words.map(({ rect }, k) => ({ says: SAYS[k % 4] ?? "", at: [rect.x, rect.y] })),
});
/** How far something hangs out of the part of the window that nothing covers. */
function outside(view: View, pane: Pane, { x, y, wide, high }: Rect): number {
  const [left, top] = onPane(view, pane, [x, y]);
  const [right, bottom] = [left + wide * view.zoom, top + high * view.zoom];
  return Math.max(
    ...[pane.side - left, right - pane.wide + pane.side],
    ...[pane.top - top, bottom - pane.high + pane.bottom],
  );
}
/** All pages and sentences, as one sees them from there. */
const seenFrom = ({ sheets, sentences }: Surface, { zoom }: View): readonly Rect[] => [
  ...sheets.all.map(rectOn),
  ...sentences.from(zoom).map(({ rect }) => rect),
];

it("shows the whole board as near as it fits, with headings that one can read", () => {
  const dice = new Dice(9);
  const wrong: unknown[] = [];
  let [count, farthest] = [0, 0];
  for (let k = 0; k < 150; k++) {
    const board = placed(anyBoard(dice));
    for (const pane of [DESK, PHONE]) {
      const surface = surfaceWith(board, pane);
      look(surface, "all");
      const { goal } = surface;
      if (!goal) {
        expect(board.pages.length + board.words.length).toBe(0);
        continue;
      }
      const all = seenFrom(surface, goal).map((rect) => outside(goal, pane, rect));
      const most = Math.max(...all);
      // Something is right at the edge, or it's as near as a board gets by itself. A name takes some room, too.
      const isNear = goal.zoom === 1 || most > -30 * goal.zoom - 3;
      // Nobody gets further away than this, not even for a board that's too large for a phone.
      const isFarthest = goal.zoom === 0.02;
      if ((most > 1 && !isFarthest) || !isNear) {
        wrong.push({ k, pane, goal, most, board });
      }
      count += 1;
      farthest += isFarthest ? 1 : 0;
    }
  }
  expect(wrong).toEqual([]);
  expect(count).toBeGreaterThan(250);
  expect(farthest).toBeLessThan(count / 20);
});

it("goes no further away for a remark that is longer than a phone is wide", () => {
  const pages = [0, 1, 2].map((k) => ({
    ...{ name: `P${k}`, x: k * 450, y: 0, wide: 390, high: 844 },
  }));
  const says = "Ask first whether somebody who isn't signed in may see any of these";
  const zoomWith = (words: Placed["words"]): number => {
    const surface = surfaceWith({ pages, words }, PHONE);
    look(surface, "all");
    return surface.goal?.zoom ?? 0;
  };
  expect(zoomWith([{ says, at: [0, -120] }])).toBeCloseTo(zoomWith([]), 2);
});

it("keeps the whole board clear of the die when the pages fit beside or above it", () => {
  const pane: Pane = { wide: 1440, high: 810, top: 86, bottom: 26, side: 24 };
  const die: Rect = { x: 1332, y: 706, wide: 96, high: 92 };
  const pages = [0, 1, 2].map((k) => ({
    name: `P${k}`,
    x: k * 580,
    y: 0,
    wide: 390,
    high: 844,
  }));
  const surface = surfaceWith({ pages, words: [] }, pane);
  surface.die = () => die;
  look(surface, "all");
  const goal = surface.goal as View;
  for (const sheet of surface.sheets.all) {
    expect(common(rectOnPane(goal, pane, rectOn(sheet)), die)).toBe(0);
  }
});

/** Pages in rows, and each row has a heading at its left. */
function rows(count: number, heading = "Plants", across = 8): Placed {
  const all = Array.from({ length: count }, (_, k) => k);
  const pages = all.map((k) => {
    const [row, column] = [Math.floor(k / across), k % across];
    const isDesk = column % 2 === 0;
    const x = Math.floor(column / 2) * 1950 + (isDesk ? 0 : 1340);
    const size = isDesk ? { wide: 1280, high: 800 } : { wide: 390, high: 844 };
    return { ...size, name: `P${k}`, x, y: row * 1100 };
  });
  const heads = pages.filter((_, k) => k % across === 0);
  return {
    pages,
    words: heading
      ? heads.map(({ y }, k) => ({ says: `${k + 1} ${heading}`, at: [-460, y] as const }))
      : [],
  };
}
function first(board: Placed, pane: Pane): Surface {
  const surface = surfaceWith(board, pane);
  expect(lookFirst(surface)).toBe(true);
  return surface;
}

it("begins with everything, as long as one can tell the pages apart", () => {
  for (const [board, pane] of [
    [rows(48), DESK],
    [rows(2), PHONE],
  ] as const) {
    const surface = first(board, pane);
    look(surface, "all");
    expect(surface.view).toEqual(surface.goal);
  }
});

it("begins on a phone with the first page and its heading, and the rows below it", () => {
  for (const heading of ["Plants", "Everything about plants", ""]) {
    const surface = first(rows(96, heading, 12), PHONE);
    const { view, sheets, sentences } = surface;
    const [page, second] = [sheets.all[0], sheets.all[12]].map((sheet) => sheet && rectOn(sheet));
    const [words] = sentences.from(view.zoom);
    for (const rect of [page, words?.rect].flatMap((one) => one ?? [])) {
      expect(outside(view, PHONE, rect)).toBeLessThan(1);
    }
    expect((page?.wide ?? 0) * view.zoom).toBeGreaterThan(heading ? 120 : 360);
    // The first row stands right at the upper end, and there is room for another one.
    expect(Math.abs(onPane(view, PHONE, [0, page?.y ?? 0])[1] - PHONE.top)).toBeLessThan(2);
    expect(outside(view, PHONE, second as Rect)).toBeLessThan(1);
    expect(words ? 22 * words.by * view.zoom : 15).toBeCloseTo(15, 5);
  }
});

it("doesn't move the view of somebody who has just drawn", () => {
  const surface = surfaceWith(rows(48), PHONE);
  surface.view = { x: 3, y: 4, zoom: 0.5 };
  surface.make([{ do: "remove", box: "P7" }]);
  expect(lookFirst(surface)).toBe(true);
  expect(surface.view).toEqual({ x: 3, y: 4, zoom: 0.5 });
  expect(lookFirst(surfaceWith({ pages: [], words: [] }, PHONE))).toBe(false);
});

it("knows the rows from above to below, each with its heading", () => {
  // With wide letters, the second one has less room at the left than it needs.
  for (const heading of ["Plants", "Plants\nWhat each of them needs, and who waters them today"]) {
    const found = rowsOn(surfaceWith(rows(20, heading), DESK)).map(({ head, pages }) => [
      head?.note?.says,
      pages.map(({ key }) => key).join(" "),
    ]);
    expect(found).toEqual([
      [`1 ${heading}`, "P0 P1 P2 P3 P4 P5 P6 P7"],
      [`2 ${heading}`, "P8 P9 P10 P11 P12 P13 P14 P15"],
      [`3 ${heading}`, "P16 P17 P18 P19"],
    ]);
  }
});
