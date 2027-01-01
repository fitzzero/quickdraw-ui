// A hand pulls a look of a part out of its place beside it, and into a page.
import { expect, it, vi } from "vitest";
import type { Point } from "#board/rect";
import { TURNS } from "#board/turn";
import { alone } from "#board/wire";
import { writeText } from "#bones/text";
import type { Act } from "#web/board/act";
import { FINGER, MOUSE } from "#web/board/aim";
import { bring } from "#web/board/bring";
import { surfaceOn } from "#web/board/fixture";
import { Library } from "#web/board/library";
import type { Picture } from "#web/board/picture";
import { hintsOf } from "#web/board/several-items";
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
function together(more = ""): readonly [ada: Surface, ben: Surface] {
  const wire = alone({ ...start, text: TEXT + more }, () => 0);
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
  const at = surface.seen([x + wide / 2, y + high / 2]);
  return bring({ at, reach, tool: surface.tools.now, target: undefined, look, edges: [] }, surface);
}
/** The names of what one sees of it. */
const namesIn = (sheet: Pick<Picture, "laid"> | undefined): readonly string[] | undefined =>
  sheet?.laid.page.cells.filter(({ at }) => sheet.laid.part.isThere[at]).map(({ box }) => box.name);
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
  expect(namesIn(act?.held)).toEqual(["Side", "Go", "Rest", "Sign in"]);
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
it("has closed what lies open on top in a look, because no page is going to show that", () => {
  const menu = "  Menu: 200 x 100, over Side, middle\n    Leave: button\n";
  const [ada] = together(menu);
  const usual = ["Side", "Go", "Rest", "Me"];
  expect(namesIn(lookOf(ada, "Menu"))).toEqual([...usual, "Menu", "Leave"]);
  const act = take(ada, "Menu");
  expect(namesIn(act?.held)).toEqual(usual);
  rest(act, [30, 200]);
  act?.end();
  expect(lineOf(ada, "Welcome")).toBe("  Side: same as Side");
});
it("says what a press and a pull do with a look, and no more than that", () => {
  const [ada] = together();
  const says = (): string => hintsOf(ada).flat().join(" ");
  const both = "Click shows it in the part Pull puts it into a page";
  const look = lookOf(ada, "signed out");
  ada.library?.hover(look);
  expect(says()).toBe(both);
  // From the side, every pull turns the board.
  ada.turnTo(TURNS[1] as never, true);
  expect(says()).toBe("Click shows it in the part");
  expect(take(ada, "signed out")).toBeUndefined();
  ada.turnTo(TURNS[0] as never, true);
  expect(says()).toBe(both);
  // Whoever may only look can't draw anything.
  ada.let(false);
  expect(says()).toBe("Click shows it in the part");
  expect(take(ada, "signed out")).toBeUndefined();
  ada.let(true);
  // Whoever takes several at once draws a frame there, as everywhere else.
  ada.adds(true);
  expect(says()).toContain("Pull draws a frame around them");
  ada.adds(false);
  // Without room beside the part, one presses the words above it, and a pull there takes the part itself.
  look.put(undefined, 1);
  expect(says()).toBe("Click shows it in the part");
});
it("lands where somebody lets go, also before the board has tried all places there", () => {
  const [ada] = together();
  const act = take(ada, "signed out");
  // So slow that there is only time for one place in each picture.
  let now = 0;
  const clock = vi.spyOn(performance, "now").mockImplementation(() => (now += 10));
  act?.move([30, 200]);
  expect([act?.isBusy, act?.ghosts]).toEqual([true, []]);
  act?.end();
  clock.mockRestore();
  expect(lineOf(ada, "Welcome")).toBe("  Side: same as Side, as signed out");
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
  const say = vi.spyOn(first.ears, "say");
  const late = take(first, "signed out");
  rest(late, [30, 200]);
  second.make([
    { do: "remove", box: "Chats.Side" },
    { do: "remove", box: "Side" },
  ]);
  late?.end();
  expect(lineOf(first, "Welcome")).toBeUndefined();
  expect(say.mock.calls).toEqual([['"Side" was deleted by someone else.']]);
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
