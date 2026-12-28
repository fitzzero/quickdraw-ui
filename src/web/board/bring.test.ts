// A hand pulls a look of a part out of its place beside it, and into a page.
import { expect, it, vi } from "vitest";
import type { Point } from "#board/rect";
import { alone } from "#board/wire";
import { writeText } from "#bones/text";
import type { Act } from "#web/board/act";
import { FINGER, MOUSE } from "#web/board/aim";
import { bring } from "#web/board/bring";
import { surfaceOn } from "#web/board/fixture";
import { Library } from "#web/board/library";
import type { Picture } from "#web/board/picture";
import type { Surface } from "#web/board/surface";

const TEXT = `Welcome: screen, 900 x 600, row
  Main: rest
    Hello: title
Chats: screen, 900 x 600, row
  Side: same as Side
  Main: rest
Side: 240 wide
  Go: link
  Rest: rest
  Me: button, only in signed in
  Sign in: button, only in signed out
`;
const PLACES = { Welcome: [0, 0], Chats: [1000, 0], Side: [0, 800] } as const;
const start = { n: 0, text: TEXT, beside: { places: PLACES, notes: [] } };
/** Two people at one board. Each of them sees the looks. */
function together(): readonly [ada: Surface, ben: Surface] {
  const wire = alone(start, () => 0);
  const both = [surfaceOn(wire), surfaceOn(wire.seat({ id: "ben", name: "Ben" }))] as const;
  for (const surface of both) {
    surface.view = { x: 600, y: 600, zoom: 0.5 };
    surface.library = new Library(surface);
    see(surface);
  }
  return both;
}
function see(surface: Surface): void {
  for (let k = 0; k < 1000 && surface.library?.step(Number.POSITIVE_INFINITY); k++) {
    // One more picture.
  }
}
const lookOf = (surface: Surface, says: string): Picture =>
  surface.library?.all.find(({ look }) => look.says === says) as Picture;
/** Goes down in the middle of this look. */
function take(surface: Surface, says: string, reach = MOUSE): Act | undefined {
  const look = lookOf(surface, says);
  const { x, y, wide, high } = look.rect ?? { x: 0, y: 0, wide: 0, high: 0 };
  const { view, pane } = surface;
  const at: Point = [
    (x + wide / 2 - view.x) * view.zoom + pane.wide / 2,
    (y + high / 2 - view.y) * view.zoom + pane.high / 2,
  ];
  expect(surface.pointAt(at).map(Math.round)).toEqual([x + wide / 2, y + high / 2].map(Math.round));
  return bring({ at, reach, tool: surface.tools.now, target: undefined, look, edges: [] }, surface);
}
/** The hand goes there, on the board, and rests until the board knows what that means. */
function rest(act: Act | undefined, at: Point): void {
  for (let isMore = true; isMore; isMore = act?.isBusy === true) {
    act?.move(at);
  }
}
const lineOf = ({ copy }: Surface, page: string): string | undefined =>
  writeText(copy.shown)
    .split(/\n(?=\S)/)
    .find((one) => one.startsWith(`${page}:`))
    ?.split("\n")
    .find((line) => line.includes("same as"));

it("hangs on the hand as large as in a page, and goes there for everybody at the board", async () => {
  const [ada, ben] = together();
  const before = writeText(ada.copy.shown);
  const act = take(ada, "signed out");
  const names = act?.held?.laid.page.cells.map(({ box }) => box.name);
  expect(names).toEqual(["Side", "Go", "Rest", "Sign in"]);
  expect(act?.held?.laid.part.w[0]).toBe(240);
  rest(act, [30, 200]);
  expect(act?.ghosts).toMatchObject([{ page: "Welcome", box: "Welcome.Side" }]);
  // Until somebody lets go, nobody else sees a change.
  expect(writeText(ben.copy.shown)).toBe(before);
  act?.end();
  for (const surface of [ada, ben]) {
    expect(lineOf(surface, "Welcome")).toBe("  Side: same as Side, as signed out");
  }
  expect([ada.picked, ben.picked]).toEqual(["Welcome.Side", undefined]);
  ada.undo();
  await vi.waitFor(() =>
    expect([ada, ben].map(({ copy }) => writeText(copy.shown))).toEqual([before, before]),
  );
});
it("comes to nothing beside all pages, and in the part itself", () => {
  const [ada] = together();
  const before = writeText(ada.copy.shown);
  for (const at of [
    [600, 1200],
    [120, 1000],
  ] as const) {
    const act = take(ada, "signed out");
    rest(act, at);
    expect(act?.ghosts).toEqual([]);
    act?.end();
  }
  expect(writeText(ada.copy.shown)).toBe(before);
});
it("follows what somebody else does meanwhile", () => {
  const [ada, ben] = together();
  const act = take(ada, "signed out");
  ben.make([{ do: "rename", box: "Side", name: "Rail" }]);
  act?.follow?.((path) => path.replace(/^Side/, "Rail"));
  rest(act, [1100, 200]);
  act?.end();
  expect(lineOf(ben, "Chats")).toBe("  Side: same as Rail, as signed out");
  // Once nobody has that part any more, there is nothing to bring.
  const [first, second] = together();
  const late = take(first, "signed out");
  rest(late, [30, 200]);
  second.make([
    { do: "remove", box: "Chats.Side" },
    { do: "remove", box: "Side" },
  ]);
  late?.end();
  expect(lineOf(first, "Welcome")).toBeUndefined();
});
it("needs a look that is large enough for a finger, and somebody who may draw", () => {
  const [ada] = together();
  // It's 56 pixels wide in the window.
  expect(take(ada, "signed out", FINGER)).toBeUndefined();
  ada.view = { ...ada.view, zoom: 0.8 };
  expect(take(ada, "signed out", FINGER)).toBeDefined();
  // One that fills the window is the ground for it.
  const { x, y, wide, high } = lookOf(ada, "signed out").rect ?? { x: 0, y: 0, wide: 0, high: 0 };
  ada.view = { x: x + wide / 2, y: y + high / 2, zoom: 14 };
  expect(take(ada, "signed out", FINGER)).toBeUndefined();
  expect(take(ada, "signed out")).toBeDefined();
});
