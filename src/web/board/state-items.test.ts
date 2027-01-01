// "States", "Many" and "Go there", as the bar shows them.
import { expect, it } from "vitest";
import { numberOf } from "#board/lay";
import { writeText } from "#bones/text";
import type { Groups, Item } from "#web/board/bar";
import type { Clipboard } from "#web/board/clipboard";
import { itemsOf } from "#web/board/commands";
import type { Field } from "#web/board/field";
import { surfaceWith } from "#web/board/fixture";
import { inOne } from "#web/board/foot";
import {
  goThere,
  isSoFor,
  manyOfPicked,
  nameOfPicked,
  statesOfPicked,
} from "#web/board/state-items";
import type { Surface } from "#web/board/surface";

const LIST = `Page: screen, 390 x 844
  List: rest
    One: 60 high
    Two: 60 high
`;
/** The panel of "States". Whoever is asked for a name types this one. */
function panel(surface: Surface, types = ""): readonly Item[] {
  const field = {
    ask: (path: string, _: string, then: (path: string, words: string) => void) =>
      then(path, types),
  };
  return statesOfPicked(surface, field).opens ?? [];
}
/** What stands on its buttons. That of the state that one sees is in brackets. */
const says = (surface: Surface): readonly string[] =>
  panel(surface).map((one) => (one.isOn ? `[${one.says}]` : one.says));
function press(surface: Surface, button: string, types?: string): void {
  const found = panel(surface, types).find((one) => one.says === button);
  expect(found, button).toBeDefined();
  found?.onPress?.();
}
const textOf = ({ copy }: Surface): string => writeText(copy.shown);

it("lists each state, makes new ones, and brings a box into all of them, one step each", () => {
  const surface = surfaceWith(LIST);
  surface.pick("Page.List");
  expect(says(surface)).toEqual(["New state"]);
  press(surface, "New state", " Empty ");
  expect(says(surface)).toEqual(["filled", "[empty]", "New state"]);
  const filled = textOf(surface);
  expect(filled).toContain("One: 60 high, only in filled\n");
  press(surface, "filled");
  expect(says(surface)).toEqual(["[filled]", "empty", "New state"]);
  // Without a name, nothing happens. And whoever types one that is there means that one.
  press(surface, "New state", "  ");
  press(surface, "New state", "FILLED");
  expect(says(surface)).toEqual(["[filled]", "empty", "New state"]);
  expect(textOf(surface)).toBe(filled);

  surface.pick("Page.List.One");
  expect(says(surface)).toEqual(["New state", "Always there"]);
  press(surface, "Always there");
  expect(textOf(surface)).toContain("One: 60 high\n");
  expect(says(surface)).toEqual(["New state"]);
  surface.undo();
  expect(textOf(surface)).toBe(filled);
  surface.undo();
  expect(textOf(surface)).toBe(LIST);
});

it("lets go of a state with another press on it, where something is always there", () => {
  const surface = surfaceWith(`Page: screen, 390 x 844
  List: rest
    One: 60 high
    More: 60 high, only in open
`);
  surface.pick("Page.List");
  press(surface, "open");
  expect(says(surface)).toEqual(["[open]", "New state"]);
  press(surface, "open");
  expect(says(surface)).toEqual(["open", "New state"]);
});

it("has nothing for a button, and says no more than what one can do", () => {
  const surface = surfaceWith(`Page: screen, 390 x 844
  Save: button
  Late: button, only in signed in
`);
  surface.pick("Page.Save");
  expect(statesOfPicked(surface, { ask: () => undefined })).toMatchObject({ isOff: true });
  surface.pick("Page.Late");
  expect(says(surface)).toEqual(["Always there"]);
});

it("leaves the states of a part to the part itself, where a press changes what one sees", () => {
  const surface = surfaceWith(`${LIST}Phone: screen, 390 x 844
  List: same as Page.List
`);
  surface.pick("Page.List");
  press(surface, "New state", "Empty");
  surface.pick("Phone.List");
  expect(statesOfPicked(surface, { ask: () => undefined })).toMatchObject({
    isOff: true,
    opens: [],
  });
});

it("switches Many on and off, one step each", () => {
  const surface = surfaceWith(`${LIST}Phone: screen, 390 x 844
  List: same as Page.List
  Row: same as Page.List.One
`);
  surface.pick("Page.List.One");
  const isOn = (): boolean | undefined => manyOfPicked(surface).isOn;
  expect(isOn()).toBe(false);
  manyOfPicked(surface).onPress?.();
  expect(isOn()).toBe(true);
  expect(textOf(surface)).toContain("One: 60 high, many\n");
  // The part says so. Where it's used again, nobody can take that back.
  surface.pick("Phone.Row");
  expect(manyOfPicked(surface)).toMatchObject({ isOn: true, isOff: true });
  surface.pick("Page.List.One");
  manyOfPicked(surface).onPress?.();
  expect(isOn()).toBe(false);
  surface.undo();
  expect(isOn()).toBe(true);
  // There is one page of its kind.
  surface.pick("Page");
  expect(manyOfPicked(surface).isOff).toBe(true);
});

it("knows that a borrowed dialog lies on top, and that its part says so", () => {
  const surface = surfaceWith(`Chat: screen, 390 x 844
  Confirm: 300 wide, over Chat, middle
    Yes: button
Phone: screen, 390 x 844
  List: rest
  Confirm: same as Chat.Confirm
`);
  // It has a tab above its page, like any other.
  expect(surface.sheetNamed("Phone")?.tops).toEqual(["Phone.Confirm"]);
  surface.pick("Phone.List");
  const isSeen = (): boolean | undefined => {
    const { page, part } = surface.sheetNamed("Phone")?.laid ?? {};
    return page && part?.isThere[numberOf(page, "Phone.Confirm.Yes")];
  };
  expect(isSeen()).toBe(false);
  expect(isSoFor(surface, "over")).toEqual({ isOn: false, isOff: false });
  surface.pick("Phone.Confirm");
  expect(isSeen()).toBe(true);
  expect(isSoFor(surface, "over")).toEqual({ isOn: true, isOff: true });
  surface.pick("Chat.Confirm");
  expect(isSoFor(surface, "over")).toEqual({ isOn: true, isOff: false });
});

it("says where a part used again comes from, and leads there", () => {
  const surface = surfaceWith(`Landing: screen, 1280 x 800, row
  Sidebar: 240 wide
    Chats: link, only in signed in
    Sign in: link, only in signed out
Phone: screen, 390 x 844
  Menu: same as Landing.Sidebar
  Out: same as Landing.Sidebar, as signed out
Other: same as Phone
`);
  surface.pick("Phone.Menu");
  expect(nameOfPicked(surface, "Menu")).toEqual({
    says: "Menu",
    also: ["same", "as on", "Landing"],
  });
  expect(goThere(surface).isAway).toBe(false);
  goThere(surface).onPress?.();
  expect(surface.picked).toBe("Landing.Sidebar");
  expect(nameOfPicked(surface, "Sidebar")).toEqual({ says: "Sidebar" });
  expect(goThere(surface).isAway).toBe(true);
  surface.pick("Other");
  expect(nameOfPicked(surface, "Other").also).toEqual(["same", "as", "Phone"]);
  surface.pick("Phone.Out");
  expect(nameOfPicked(surface, "Out").also).toEqual(["same", "as on", "Landing, signed out"]);
});

it("shares one place with everything else that comes and goes in a narrow window", () => {
  const surface = surfaceWith(`Landing: screen, 390 x 844
  Save: button
Again: same as Landing
`);
  surface.pane = { ...surface.pane, wide: 390 };
  const clipboard = {} as Clipboard;
  const comes = (path: string): readonly string[] => {
    surface.pick(path);
    const groups = itemsOf(surface, {} as Field, clipboard) as Groups;
    const all = inOne(groups, surface, clipboard).comes ?? [];
    return all.flatMap(({ isAway, says: name }) => (isAway ? [] : [name]));
  };
  expect(comes("Landing.Save")).toEqual([]);
  expect(comes("Landing")).toEqual(["Whole board"]);
  expect(comes("Again")).toEqual(["Go there"]);
});
