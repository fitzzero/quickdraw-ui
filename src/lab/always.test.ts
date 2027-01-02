// A page can show a part always in the same state. Everywhere, that looks like the page on which somebody has written down all
// that is there then: on the board, in an app and in the lab.
import { expect, it, vi } from "vitest";
import { oddTree, SIGNED, withSame } from "#board/drawings";
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import { looksOn } from "#board/library";
import { lookAt } from "#board/looks";
import { Dice } from "#board/robot";
import { pathOf } from "#board/shown";
import { choose, NO_STATES } from "#board/states";
import { entryAt, find, insideOf, whole } from "#bones/address";
import { change } from "#bones/lines";
import { resolve } from "#bones/resolve";
import { isSeenOn, writtenIn } from "#bones/shown-as";
import { readText, writeText } from "#bones/text";
import { type Box, entries, statesOf, type Tree } from "#bones/tree";
import type { Drawing } from "#draw/check";
import type { Filled } from "#draw/fill";
import { prepareFor } from "#engine/page";
import { filledFor } from "#lab/filled";
import { statesAsText } from "#lab/index";
import { looksOf } from "#lab/looks";
import { appOf } from "#lab/pieces";
import { placesOf } from "#lab/place";
import { bones } from "#skin/bones";
import { sample } from "#twin/sample";
import { write } from "#twin/write";

vi.setConfig({ testTimeout: 60_000 });

/**
 * Where a press leads, and what a box lies over or stands at, isn't what this is about. And some names mean more: a list has
 * no rows in a state called "empty", and one sees nothing of a "Row" that only puts others in order.
 */
function flat(tree: Tree): Tree {
  const go = (boxes: readonly Box[]): readonly Box[] =>
    boxes.map(({ over: _over, near: _near, ...box }) => ({
      ...box,
      ...(box.inside && { inside: go(box.inside) }),
    }));
  const text = writeText(resolve({ boxes: go(tree.boxes), arrows: [] }).tree);
  const anew = { empty: "busy", Row: "Line", Column: "Stack" } as const;
  return readText(text.replaceAll(/\b(?:empty|Row|Column)\b/g, (one) => anew[one as "Row"])).tree;
}
/**
 * The same page without any part, in the simplest way that somebody could think of. Where some states always count, whatever
 * isn't there in those is left out, and all else is always there. Nobody can write down each of these: a box can have a size,
 * and take the rest because its part does.
 */
function spelledOut(tree: Tree, name: string): Tree | undefined {
  const go = (box: Box, around: readonly string[]): Box => {
    const { same: _same, as, ...facts } = whole(tree, box);
    const count = as === undefined ? around : [as].flat();
    const kids = insideOf(tree, box).map((kid) => [kid, statesOf(whole(tree, kid))] as const);
    const now = count.filter((state) => kids.some(([, states]) => states.includes(state)));
    const inside = kids.flatMap(([kid, states]) => {
      const { onlyIn, ...own } = go(kid, count);
      const state = now.length === 0 && onlyIn !== undefined && { onlyIn };
      const isThere = now.length === 0 || states.every((one) => now.includes(one));
      return isThere ? [{ ...own, ...state }] : [];
    });
    return { ...facts, name: box.name, inside };
  };
  const page = tree.boxes.find((one) => one.name === name) ?? { name };
  const { tree: made, wrong } = resolve({ boxes: [go(page, [])], arrows: [] });
  return wrong.length === 0 ? made : undefined;
}
/** What an app shows when its code gives an example for everything that it's asked for. */
const inApp = (tree: Tree, screen: string): string =>
  bodyOf({ drawing: tree as Drawing, screen, values: sample(tree, screen) });
const inLab = (tree: Tree, name: string): string =>
  bodyOf(filledFor({ tree, name }, { open: [], states: NO_STATES }, { fields: "filled" }));
/** The page as HTML. It also says out of which drawing somebody has made it, and here that's always another one. */
const bodyOf = (filled: Filled): string =>
  write(filled, bones).body.replace(/ data-made="[^"]*"/, "");

/** Says whether somebody could write it down. */
function expectAlike(tree: Tree, name: string, what = name): boolean {
  const plain = spelledOut(tree, name);
  if (!plain) {
    return false;
  }
  expect(entries(plain).some(({ box }) => box.same !== undefined || box.as !== undefined)).toBe(
    false,
  );
  expect(lookAt(tree, name), `${what}, on the board`).toBe(lookAt(plain, name));
  expect(inApp(tree, name), `${what}, in an app`).toBe(inApp(plain, name));
  expect(inLab(tree, name), `${what}, in the lab`).toBe(inLab(plain, name));
  return true;
}

it("shows a sidebar signed out, on the pages that say so", () => {
  const { tree } = readText(SIGNED);
  for (const name of ["Home", "Welcome", "Late"]) {
    expect(expectAlike(tree, name)).toBe(true);
  }
  expect(inApp(tree, "Home")).toContain("Me");
  expect(inApp(tree, "Welcome")).not.toContain("Me<");
  expect(inApp(tree, "Welcome")).toContain("Nobody");
});
it("has no rows where one always sees a list empty", () => {
  const { tree } = readText(SIGNED.replaceAll("as signed out", "as signed out, as empty"));
  const [usual, empty] = [inApp(tree, "Home"), inApp(tree, "Welcome")];
  const rows = (body: string): number => body.split('role="listitem"').length - 1;
  expect([rows(usual), rows(empty)]).toEqual([3, 0]);
  expect(empty).toContain("No beds yet.</");
  expect(empty).toBe(inLab(tree, "Welcome"));
});
it("shows the same as with everything spelled out, in any drawing", () => {
  let count = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const dice = new Dice(seed);
    const tree = flat(withSame(dice, oddTree(dice)));
    for (const { name, inside } of tree.boxes) {
      const isAbout = entries({ boxes: [{ name, inside: inside ?? [] }], arrows: [] }).some(
        ({ box }) => box.as !== undefined,
      );
      count += isAbout && expectAlike(tree, name, `${seed}: ${name}`) ? 1 : 0;
    }
  }
  expect(count).toBeGreaterThan(200);
});

// --- a form with its mistakes, and two states at once

const FORM = `Usual: screen, 390 x 844
  Form: same as Form
Wrong: screen, 390 x 844
  Form: same as Form, as wrong
Form
  Email label: text "E-mail", for Email
  Email: field
  Email mistake: text "That's no address", for Email, only in wrong
  Size: choice "S", "M", row
  Size mistake: text "None is left", for Size, only in wrong
  Loud: slider
  Loud mistake: text "Too loud", for Loud, only in wrong
  Name: field "Your name"`;
it("shows a form with its mistakes as one where code says each of them", () => {
  const { tree } = readText(FORM);
  const all = ["Email", "Size", "Loud"].map((name) => [`Form/${name}/wrong`, ["wrong"]] as const);
  const values = sample(tree, "Usual", Object.fromEntries(all));
  const told = bodyOf({ drawing: tree as Drawing, screen: "Usual", values });
  expect(inApp(tree, "Wrong")).toBe(told);
  expect(inLab(tree, "Wrong").split("aria-invalid").length).toBe(told.split("aria-invalid").length);
  expect(told).toContain("None is left");
  expect(inApp(tree, "Usual")).not.toContain("aria-invalid");
  // All of these are looks of the usual one, and of this one they are the only one.
  const saysOf = (page: string): readonly string[] => looksOf(tree, page).map(({ says }) => says);
  expect(saysOf("Usual")).toEqual(["", "wrong"]);
  expect(saysOf("Wrong")).toEqual([""]);
  const wrongText = statesAsText({ app: tree }, "Wrong").find(
    ({ says }) => says === "as usual",
  )?.text;
  expect(wrongText).toBe("Wrong: screen, 390 x 844\n  Form: same as Form, as wrong\n");
  // Where the form is no part of its own, each text stands there.
  const own = readText(`Page: screen
  One: same as Page.Two, as wrong
  Two
    Email: field
    Mistake: text "No", for Email, only in wrong`).tree;
  const pageText = statesAsText({ app: own }, "Page").find(({ says }) => says === "as usual")?.text;
  expect(pageText).toContain('    Mistake: text "No", for ');
  expect(pageText?.match(/Mistake/g)).toHaveLength(1);
});
it("shows what needs two states at once like the page on which somebody has chosen both", () => {
  const list = (...rows: readonly string[]): string => ["List", ...rows].join("\n    ");
  const { tree } = readText(`Usual: screen
  List: same as List
Slow: screen
  List: same as List, as slow
List
  Row: link, many, only in filled
  Gray: 60 high, many, only in loading
  Slow: text "The server is slow", only in loading, only in slow`);
  const { tree: plain } = readText(
    `Slow: screen\n  ${list("Gray: 60 high, many", 'Slow: text "The server is slow"')}`,
  );
  expect(inApp(tree, "Slow")).toBe(inApp(plain, "Slow"));
  /** All that one sees of the list, and where. */
  const look = (page: string, states = NO_STATES): readonly unknown[] => {
    const { page: all, part } = layPage(tree, page, { ...MEANS, states });
    const seen = all.cells.filter(({ at }) => at > 0 && part.isThere[at]);
    return seen.map(({ at, box }) => [box.name, part.y[at], part.h[at]]);
  };
  expect(look("Slow")).toEqual(look("Usual", choose(tree, NO_STATES, "List", "slow")));
  expect(look("Slow")).toHaveLength(3);
  const saysOf = (page: string): readonly string[] => looksOf(tree, page).map(({ says }) => says);
  expect([saysOf("Slow"), saysOf("Usual")]).toEqual([[""], ["", "loading", "loading, slow"]]);
});

// --- the looks of such a page

const APP = readText(`Home: screen, 1280 x 800, row
  Side: same as Side
  Main: rest
Welcome: screen, 1280 x 800, row
  Side: same as Side, as signed out, 240 wide
  Main: rest
    Now: text "Hello", only in now
    Late: text "Good night", only in late
Side: 280 wide
  Me: same as Avatar, only in signed in
  Nobody: only in signed out
    Go: button "Sign in"
Avatar: 40 x 40
  Face: picture, only in filled
  Wait: text, only in loading
`).tree;
it("has no other look for it on that page, neither in the lab nor beside a part on the board", () => {
  const saysOf = (page: string): readonly string[] => looksOf(APP, page).map(({ says }) => says);
  expect(saysOf("Side")).toEqual(["", "signed out", "loading"]);
  expect(saysOf("Home")).toEqual(["", "signed out", "loading"]);
  expect(saysOf("Welcome")).toEqual(["", "late"]);
  const { tree } = change(APP, "add Card: 300 wide\n  Side: same as Side, as signed out");
  expect(looksOn(tree, "Card").map(({ says }) => says)).toEqual([""]);
});
it("goes along with its page in all else, also where that is only there in its own state", () => {
  const { tree } = readText(`Gate: screen
  Side: same as Side, as signed out
  Main
    Row: link, only in filled
    Gray: 30 high, only in loading
Other: screen
  Side: same as Side
Side
  Me: text, only in signed in
  Out: only in signed out
    List
      Row: link, only in filled
      Gray: 30 high, only in loading`);
  const looks = looksOf(tree, "Gate", (path) => path === "Side" || path.startsWith("Side."));
  expect(looks.map(({ says, states }) => [says, [...states.keys()]])).toEqual([
    ["", []],
    ["loading", ["Side.Out.List", "Gate.Main"]],
  ]);
});
it("chooses no state of the part for what is only there in the one that one always sees", () => {
  const { tree } = readText(`Gate: screen
  Side: same as Side, as signed out
Side
  Me: text, only in signed in
  Out: only in signed out
    List
      Row: link, only in filled
      Gray: 30 high, only in loading
    Foot: button
    Help: over Side, below Foot
      Why: button`);
  expect(
    looksOf(tree, "Gate").map(({ says, states, open }) => [says, [...states.keys()], open]),
  ).toEqual([
    ["", [], []],
    ["loading", ["Side.Out.List"], []],
    ["Help", [], ["Side.Out.Help"]],
  ]);
});
it.each([
  ["A", "B"],
  ["B", "A"],
])(
  "looks at a box in every state when the page shows it as usual as well: %s before %s",
  (first) => {
    const a = `
  A
    One: button, only in x
    Two: only in y
      P: text, only in p
      Q: text, only in q`;
    const b = "\n  B: same as Page.A, as x";
    const { tree } = readText(`Page: screen${first === "A" ? a + b : b + a}`);
    const looks = looksOf(tree, "Page");
    expect(looks.map(({ says, states }) => [says, [...states.keys()]])).toEqual([
      ["", []],
      ["y", ["Page.A"]],
      ["q", ["Page.A", "Page.A.Two"]],
    ]);
    const { page, part } = layPage(tree, "Page", {
      ...MEANS,
      states: looks[2]?.states ?? NO_STATES,
    });
    const seen = page.cells.filter(({ at }) => part.isThere[at]).map(({ box }) => box.name);
    expect(seen.filter((name) => "APQTwoOne".includes(name)).sort()).toEqual([
      "A",
      "One",
      "Q",
      "Two",
    ]);
  },
);
it("has no look for a menu that nobody can open there, because one never sees its button", () => {
  const { tree } = readText(`Home: screen
  Side: same as Side
Gate: screen
  Side: same as Side, as shut
Side
  Me: button, only in open
  Ask: button, only in shut
  Menu: over Side, below Me
    More: button
  Sub: over Side, right of Menu.More
    Out: button
  Help: over Side, below Ask
    Why: button
  Row: many
    Box: rest
      Edit: button, only in open
      Late: button, only in shut
      Tools: over Row.Box, below Row.Box.Edit
        Cut: button
      Hint: over Row.Box, below Row.Box.Late
        Why: button`);
  const opensOn = (page: string): readonly string[] =>
    looksOf(tree, page).flatMap(({ says, open }) => (open.length > 0 ? says : []));
  expect(opensOn("Home")).toEqual(["Menu", "Sub", "Help", "Tools", "Hint"]);
  expect(opensOn("Gate")).toEqual(["Help", "Hint"]);
  // Also when the menu stands on the page itself. With the part there as usual as well, somebody can open it.
  const own = (...copies: readonly string[]): readonly string[] => {
    const page = ["Page: screen", ...copies, "Own: over Page, below Side.Me"].join("\n  ");
    const parts = "Side\n  Me: button, only in open\n  Ask: button, only in shut";
    return looksOf(readText(`${page}\n${parts}`).tree, "Page").map(({ says }) => says);
  };
  expect(own("One: same as Side, as shut")).toEqual([""]);
  expect(own("One: same as Side, as shut", "Two: same as Side")).toEqual(["", "shut", "Own"]);
});
it("says so in the text of each look", () => {
  const texts = statesAsText({ app: APP }, "Welcome").map(({ text }) => text.split("\n")[1]);
  expect(texts).toEqual(Array(2).fill("  Side: same as Side, as signed out, 240 wide"));
  // Where it isn't a part of its own, only what one sees of it stands there.
  const { tree } = readText(`Page: screen
  One: same as Page.Two, as signed out
  Two
    Me: text, only in signed in
    Go: text, only in signed out`);
  expect(statesAsText({ app: tree }, "Page")[0]?.text).toBe(`Page: screen
  One
    Go: text
  Two
    Me: text
`);
});
it("says it in that text of each other part that knows the state, and of whatever is around one", () => {
  const { tree } = readText(`Page: screen
  One: same as Page.Two, as shut
  Two
    User
      Me: text, only in open
      Go: text, only in shut
    Logo: same as Logo
    Why: same as Why
    Note: text "Bye", over Page, bottom, only in shut
    Ask: text "Sure?", over Page, middle
Other: screen
  Logo: same as Logo
  Why: same as Why
Logo
  Face: picture
Why
  In: text, only in open
  Out: text, only in shut`);
  // What lies on top is there without anybody opening it when it's only there in that state.
  expect(statesAsText({ app: tree }, "Page")[0]?.text).toBe(`Page: screen
  One
    User
      Go: text
    Logo: same as Logo
    Why: same as Why, as shut
    Note: text "Bye", over Page, bottom
  Two
    User
      Me: text
    Logo: same as Logo
    Why: same as Why
`);
});
it("knows on which pages one sees a part, and where", () => {
  const app = appOf({ app: APP });
  const pagesOf = (name: string): readonly string[] =>
    app.called(name)?.pages.map((one) => one.name) ?? [];
  expect(pagesOf("Side")).toEqual(["Home", "Welcome"]);
  // On the other one, somebody is always signed out.
  expect(pagesOf("Avatar")).toEqual(["Home"]);
  const places = [...placesOf({ tree: APP, name: "Avatar", path: "Avatar" }, "desk")];
  expect(places.map(({ at }) => at)).toEqual(["Home.Side.Me", "Page.Avatar"]);
  // Also when another box is around it.
  const { tree } = readText(`Home: screen
  Side: same as Side
Gate: screen
  Side: same as Side, as shut
Side
  Foot
    Me: same as Me, only in open
    Why: text, only in shut
Me: 40 x 40`);
  const deeper = [...placesOf({ tree, name: "Me", path: "Me" }, "desk")];
  expect(deeper.map(({ at }) => at)).toEqual(["Home.Side.Foot.Me", "Page.Me"]);
});
it("knows of any box on which pages one sees it, in any drawing", () => {
  let [seen, never] = [0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const dice = new Dice(seed);
    const tree = withSame(dice, oddTree(dice));
    for (const page of tree.boxes) {
      // Whatever the engine lists there, by where it's written, and each part that one sees by that.
      const list = prepareFor(tree, page.name, bones, null);
      const shown = new Set<string>();
      for (const { at } of list.cells) {
        for (let path = writtenIn(tree, pathOf(list, at)); path !== undefined; ) {
          shown.add(path);
          const { same } = entryAt(tree, path)?.box ?? {};
          path = same === undefined ? undefined : find(tree, same).path;
        }
      }
      for (const { path } of entries(tree)) {
        const isShown = shown.has(path);
        expect(isSeenOn(tree, page, path), `${seed}: ${path} on ${page.name}`).toBe(isShown);
        [seen, never] = [seen + (isShown ? 1 : 0), never + (isShown ? 0 : 1)];
      }
    }
  }
  expect(Math.min(seen, never)).toBeGreaterThan(10_000);
});
