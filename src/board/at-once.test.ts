import { expect, it } from "vitest";
import { readText } from "#bones/text";
import { heldOf, joined, NO_STATES, seenAtOnce, showing, together, toggled } from "#board/at-once";

it("keeps pages and sentences together, and the boxes of one page", () => {
  expect(together(["Home", '"a', "Shop", "Home"])).toEqual(["Home", '"a', "Shop"]);
  expect(together(["Home.Card", "Home.List.Card"])).toEqual(["Home.Card", "Home.List.Card"]);
  // Of two sorts it's the one that most of them are, and otherwise the first one.
  expect(together(["Home", "Shop.One", "Shop.Two"])).toEqual(["Shop.One", "Shop.Two"]);
  expect(together(["Home.One", "Shop.Two"])).toEqual(["Home.One"]);
  // One that lies in another one doesn't count twice. A page can begin with the name of another one.
  expect(together(["Home.List.Card", "Home.List", "Home.List 2"])).toEqual([
    ...["Home.List", "Home.List 2"],
  ]);
  // The number of a sentence can have a dot in it, and still it's no box.
  expect(together(['"me:1.1', '"me:1', "Home"])).toEqual(['"me:1.1', '"me:1', "Home"]);
  expect(together([])).toEqual([]);
});

it("takes one more, lets one go, or begins anew", () => {
  expect(toggled(["Home"], "Shop")).toEqual(["Home", "Shop"]);
  expect(toggled(["Home", "Shop"], "Home")).toEqual(["Shop"]);
  expect(toggled(["Home", '"a'], "Home.Card")).toEqual(["Home.Card"]);
  expect(toggled(["Home.Card"], "Shop.Card")).toEqual(["Shop.Card"]);
  expect(toggled(["Home.List.One", "Home.Foot"], "Home.List")).toEqual(["Home.Foot", "Home.List"]);
  expect(toggled(["Home.List", "Home.Foot"], "Home.List.One")).toEqual([
    ...["Home.Foot", "Home.List.One"],
  ]);
  expect(joined(["Home", "Me"], ["Me", "Shop"])).toEqual(["Home", "Me", "Shop"]);
  expect(joined(["Home.Card"], ["Me", "Shop"])).toEqual(["Me", "Shop"]);
  expect(joined(["Home"], [])).toEqual(["Home"]);
});

it("says that one alone is selected as it always was", () => {
  const nothing = { picked: undefined, noted: undefined };
  expect(heldOf([])).toEqual({ ...nothing, several: [] });
  expect(heldOf(["Home.Card"])).toEqual({ ...nothing, picked: "Home.Card", several: [] });
  expect(heldOf(['"me:1'])).toEqual({ ...nothing, noted: "me:1", several: [] });
  expect(heldOf(["Home", '"a'])).toEqual({ ...nothing, several: ["Home", '"a'] });
});

const { tree: TREE } = readText(`Home: screen
  List
    Gray: 40 high, only in loading
    Hint: 40 high, only in empty
    Red: 40 high, only in empty
  Sure: 200 wide, over Home, middle
    Yes: 40 high
    More: 90 wide, over Home, top
  Menu: 200 wide, over Home, top
`);
const seen = (...names: readonly string[]): ReturnType<typeof seenAtOnce> =>
  seenAtOnce(TREE, NO_STATES, names);

it("goes on with a page as long as one sees the part on it", () => {
  const { tree } = readText(`Home: screen
  Side: same as Side
Gate: screen
  Side: same as Side, as shut
Side
  Me: same as Me, only in open
  Why: text, only in shut
Me: 40 x 40`);
  const on = (path: string | undefined, part: string): readonly string[] =>
    showing(tree, path, part);
  expect([on("Gate.Side", "Side"), on("Gate", "Side")]).toEqual([["Gate.Side"], ["Gate"]]);
  expect([on("Home.Side", "Me"), on("Gate.Side", "Me")]).toEqual([["Home.Side"], []]);
  expect([on(undefined, "Me"), on("Nope", "Me")]).toEqual([[], []]);
});
it("shows the state in which all of them are there, and leaves out what isn't there with the first one", () => {
  const { names, states } = seen("Home.List.Hint", "Home.List.Red", "Home.List.Gray", "Home");
  expect(names).toEqual(["Home.List.Hint", "Home.List.Red", "Home"]);
  expect(states.get("Home.List")?.is).toBe("empty");
  expect(seen("Home.List.Gray", "Home.List.Red").names).toEqual(["Home.List.Gray"]);
});

it("shows what lies on top for them, but never two of those that take turns", () => {
  expect(seen("Home.Sure", "Home.Menu")).toMatchObject({ names: ["Home.Sure"], over: "Home.Sure" });
  expect(seen("Home.Menu", "Home.List", '"a')).toMatchObject({
    names: ["Home.Menu", "Home.List", '"a'],
    over: "Home.Menu",
  });
  // One that lies on another one shows both.
  expect(seen("Home.Sure.Yes", "Home.Sure.More")).toMatchObject({
    names: ["Home.Sure.Yes", "Home.Sure.More"],
    over: "Home.Sure.More",
  });
  expect(seen("Home.List", '"a').over).toBeUndefined();
});
