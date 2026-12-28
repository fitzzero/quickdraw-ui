// A page can show a part always in the same state. Everywhere, that looks like the page on which somebody has written down all
// that is there then: on the board, in an app and in the lab.
import { expect, it, vi } from "vitest";
import { oddTree, SIGNED, withSame } from "#board/drawings";
import { looksOn } from "#board/library";
import { lookAt } from "#board/looks";
import { Dice } from "#board/robot";
import { pathOf } from "#board/shown";
import { NO_STATES } from "#board/states";
import { entryAt, find, insideOf, whole, writtenIn } from "#bones/address";
import { change } from "#bones/lines";
import { resolve } from "#bones/resolve";
import { isSeenOn } from "#bones/shown-as";
import { readText, writeText } from "#bones/text";
import { type Box, entries, statesOf, type Tree } from "#bones/tree";
import type { Drawing } from "#draw/check";
import { prepareFor } from "#engine/page";
import { filledFor } from "#lab/filled";
import { looksAsText } from "#lab/index";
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
  write({ drawing: tree as Drawing, screen, values: sample(tree, screen) }, bones).body;
const inLab = (tree: Tree, name: string): string =>
  write(filledFor({ tree, name }, { open: [], states: NO_STATES }, { fields: "filled" }), bones)
    .body;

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
it("says so in the text of each look", () => {
  const texts = looksAsText({ app: APP }, "Welcome").map(({ text }) => text.split("\n")[1]);
  expect(texts).toEqual(Array(2).fill("  Side: same as Side, as signed out, 240 wide"));
  // Where it isn't a part of its own, only what one sees of it stands there.
  const { tree } = readText(`Page: screen
  One: same as Page.Two, as signed out
  Two
    Me: text, only in signed in
    Go: text, only in signed out`);
  expect(looksAsText({ app: tree }, "Page")[0]?.text).toBe(`Page: screen
  One
    Go: text
  Two
    Me: text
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
