// What one looks at on a board: the states of boxes, and what lies on top. All of that is one's own view.
import { expect, it } from "vitest";
import { MEANS } from "#board/fixture";
import { numberOf, statesAt } from "#board/lay";
import { choose, newState, NO_STATES } from "#board/states";
import { alone } from "#board/wire";
import { readText, writeText } from "#bones/text";
import { MOUSE } from "#web/board/aim";
import { surfaceOn, surfaceWith } from "#web/board/fixture";
import { lift } from "#web/board/take";
import { Sheets } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** The names of all that one sees on a page. */
function seen(surface: Surface, page = "Page"): readonly string[] {
  const { page: list, part } = surface.sheetNamed(page)?.laid ?? {};
  return list?.cells.filter(({ at }) => part?.isThere[at]).map(({ box }) => box.name) ?? [];
}
/** Which state a box shows, and all that it has. */
function statesOf(surface: Surface, path: string): readonly (string | undefined)[] {
  const { laid } = surface.sheetNamed(path.split(".")[0]) ?? {};
  const given = laid && statesAt(laid.part, numberOf(laid.page, path));
  return given ? [given.is, ...given.states] : [];
}
/** As the bar does it: in one stroke, and then one looks at it. */
function addState(surface: Surface, path: string, words: string): void {
  const { state, changes } = newState(surface.copy.shown, path, words) ?? {};
  surface.make(changes ?? []);
  surface.choose(path, state);
}

const LIST = `Page: screen, 390 x 844
  List
    One: 60 high
    Two: 60 high
  Foot: 40 high
`;
const MENU = `Page: screen, 390 x 844
  Sign in: link, only in signed out
  Me: link, only in signed in
  Menu: over Page, only in signed in
    Leave: link
  Ask: over Page
`;

it("shows the state that something on top belongs to, and closes it in any other one", () => {
  const surface = surfaceWith(MENU);
  expect(seen(surface)).toEqual(["Page", "Sign in"]);
  surface.pick("Page.Menu.Leave");
  expect(seen(surface)).toEqual(["Page", "Me", "Menu", "Leave"]);
  // It closes, and the page still shows that state.
  surface.pick("Page");
  expect(seen(surface)).toEqual(["Page", "Me"]);
  surface.pick("Page.Menu");
  surface.choose("Page", "signed out");
  expect(surface.picked).toBe("Page");
  expect(seen(surface)).toEqual(["Page", "Sign in"]);
  // What belongs to no state stays open in all of them.
  surface.pick("Page.Ask");
  surface.choose("Page", "signed in");
  expect(seen(surface)).toEqual(["Page", "Me", "Ask"]);
});
it("shows the same on paper, and in other colors", () => {
  const surface = surfaceWith(MENU);
  surface.pick("Page.Menu");
  expect(seen(surface.forPaper(surface.looks))).toEqual(["Page", "Me", "Menu", "Leave"]);
  surface.choose("Page", "signed out");
  expect(seen(surface.forPaper(surface.looks))).toEqual(["Page", "Sign in"]);
  surface.choose("Page", "signed in");
  const { over: _, states: _states, ...plain } = surface.looks;
  surface.renew(plain);
  expect(seen(surface)).toEqual(["Page", "Me"]);
});
it("empties a list in one step, and brings the rows back in one", () => {
  const surface = surfaceWith(LIST);
  surface.pick("Page.List");
  addState(surface, "Page.List", "empty");
  expect(seen(surface)).toEqual(["Page", "List", "Foot"]);
  expect(statesOf(surface, "Page.List")).toEqual(["empty", "filled", "empty"]);
  surface.choose("Page.List", "filled");
  expect(statesOf(surface, "Page.List")).toEqual(["filled", "filled", "empty"]);
  expect(seen(surface)).toEqual(["Page", "List", "One", "Two", "Foot"]);
  surface.choose("Page.List", "empty");
  surface.undo();
  expect(writeText(surface.copy.shown)).toBe(LIST);
  expect(seen(surface)).toEqual(["Page", "List", "One", "Two", "Foot"]);
  expect(statesOf(surface, "Page.List")).toEqual([]);
});
it("goes on in a state after a step back, also when that was all that was in it", () => {
  const surface = surfaceWith(LIST);
  surface.pick("Page.List");
  addState(surface, "Page.List", "empty");
  surface.make([{ do: "add", into: "Page.List", box: { name: "Hint", onlyIn: "empty" } }]);
  surface.pick("Page.List.Hint");
  surface.undo();
  expect(seen(surface)).toEqual(["Page", "List", "Foot"]);
});
it("forgets a state in which nothing is once something else is selected", () => {
  const surface = surfaceWith(LIST);
  surface.pick("Page.List");
  addState(surface, "Page.List", "empty");
  surface.pick(undefined);
  expect(seen(surface)).toEqual(["Page", "List", "Foot"]);
  surface.pick("Page.Foot");
  expect(statesOf(surface, "Page.List")).toEqual(["filled", "filled"]);
});
it("keeps it while a hand carries the first box there", () => {
  const surface = surfaceWith(LIST);
  surface.pick("Page.List");
  addState(surface, "Page.List", "empty");
  const [sheet] = surface.sheets.all;
  if (!sheet) {
    throw new Error("there is no page");
  }
  surface.act = lift(surface, { sheet, path: "Page.Foot", isThing: true }, [195, 100], MOUSE);
  expect(seen(surface)).toEqual(["Page", "List", "Foot"]);
  surface.act.move([195, 40]);
  const { act } = surface;
  surface.act = undefined;
  act.end();
  expect(surface.picked).toBe("Page.List.Foot");
  expect(writeText(surface.copy.shown)).toContain("    Foot: 40 high, only in empty\n");
  expect(statesOf(surface, "Page.List")).toEqual(["empty", "filled", "empty"]);
});
it("shows a list with its title to whoever comes, and as one likes it on paper", async () => {
  const wire = alone(LIST);
  const mine = surfaceOn(wire);
  mine.pick("Page.List");
  addState(mine, "Page.List", "empty");
  mine.make([{ do: "set", box: "Page.List.One", facts: {}, not: ["onlyIn"] }]);
  mine.make([
    { do: "add", into: "Page.List", box: { name: "Hint", kind: "text", onlyIn: "empty" } },
  ]);
  await new Promise((then) => {
    setTimeout(then);
  });
  expect(seen(mine)).toEqual(["Page", "List", "One", "Hint", "Foot"]);
  const hers = surfaceOn(wire.seat({ id: "ada", name: "Ada" }));
  expect(seen(hers)).toEqual(["Page", "List", "One", "Two", "Foot"]);
  // One more press on the word shows none of them.
  hers.choose("Page.List", undefined);
  expect(statesOf(hers, "Page.List")).toEqual([undefined, "filled", "empty"]);
  for (const one of [hers, hers.forPaper(hers.looks)]) {
    expect(seen(one)).toEqual(["Page", "List", "One", "Foot"]);
  }
  hers.pick("Page.Foot");
  expect(seen(hers)).toEqual(["Page", "List", "One", "Foot"]);
});
it("goes along with a box that gets another name or another place", () => {
  const surface = surfaceWith(LIST);
  surface.pick("Page.List");
  addState(surface, "Page.List", "empty");
  surface.make([{ do: "rename", box: "Page.List", name: "Chats" }]);
  surface.make([{ do: "rename", box: "Page", name: "Home" }]);
  expect(statesOf(surface, "Home.Chats")).toEqual(["empty", "filled", "empty"]);
  expect(seen(surface, "Home")).toEqual(["Home", "Chats", "Foot"]);
});
it("is one's own view, and nobody else at the board sees another state for it", async () => {
  /** A stroke only goes on its way once the one before it has been answered. */
  const sent = (): Promise<void> =>
    new Promise((then) => {
      setTimeout(then);
    });
  const wire = alone(LIST);
  const [mine, hers] = [surfaceOn(wire), surfaceOn(wire.seat({ id: "ada", name: "Ada" }))];
  mine.pick("Page.List");
  addState(mine, "Page.List", "empty");
  // What was in there is in a state now, and that's in the drawing. Which one somebody looks at isn't.
  expect(statesOf(hers, "Page.List")).toEqual(["filled", "filled"]);
  expect(seen(hers)).toEqual(["Page", "List", "One", "Two", "Foot"]);
  mine.make([{ do: "add", into: "Page.List", box: { name: "Hint", onlyIn: "empty" } }]);
  await sent();
  expect(statesOf(hers, "Page.List")).toEqual(["filled", "filled", "empty"]);
  expect(seen(hers)).toEqual(["Page", "List", "One", "Two", "Foot"]);
  expect(seen(mine)).toEqual(["Page", "List", "Hint", "Foot"]);
  const text = writeText(mine.copy.shown);
  hers.choose("Page.List", "empty");
  mine.choose("Page.List", "filled");
  expect(seen(hers)).toEqual(["Page", "List", "Hint", "Foot"]);
  expect(seen(mine)).toEqual(["Page", "List", "One", "Two", "Foot"]);
  expect([mine, hers].map(({ copy }) => writeText(copy.shown))).toEqual([text, text]);
  // Somebody else puts what one has selected into another state. One goes along, and they don't.
  mine.pick("Page.List.Two");
  hers.make([{ do: "set", box: "Page.List.Two", facts: { onlyIn: "empty" } }]);
  await sent();
  expect(seen(mine)).toEqual(["Page", "List", "Two", "Hint", "Foot"]);
});
it("lays out only the pages on which one looks at something else", () => {
  const { tree } = readText(`Page: screen
  List
    One: only in filled
    Hint: text, only in empty
  Ask: over Page
Phone: screen
  List: same as Page.List
Other: screen
  List
    One: only in filled`);
  const sheets = new Sheets();
  sheets.follow(tree, MEANS);
  const anew = (means: typeof MEANS): readonly string[] => {
    const before = new Map(sheets.all.map(({ name, laid }) => [name, laid.part]));
    sheets.follow(tree, means);
    // All of them know what one looks at now, also those that stay as they are.
    const { states, over } = means;
    expect(sheets.all.map(({ laid }) => [laid.means.states, laid.means.over])).toEqual(
      sheets.all.map(() => [states, over]),
    );
    return sheets.all
      .filter(({ name, laid }) => laid.part !== before.get(name))
      .map(({ name }) => name);
  };
  const states = choose(tree, NO_STATES, "Page.List", "empty");
  expect(anew({ ...MEANS, states })).toEqual(["Page", "Phone"]);
  expect(anew({ ...MEANS, states, over: "Page.Ask" })).toEqual(["Page"]);
  expect(anew({ ...MEANS, states })).toEqual(["Page"]);
  expect(anew({ ...MEANS, skin: { ...MEANS.skin }, states })).toEqual(["Page", "Phone", "Other"]);
});
