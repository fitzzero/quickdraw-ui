// A box goes out of a board as a text, and comes in again on this board or on another one.
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { clipHere, clipOf } from "#board/clip";
import { anyTree, lostIn, oddTree, SIGNED } from "#board/drawings";
import { lookOf } from "#board/looks";
import { type Drawn, pasted, type Target } from "#board/paste";
import { Dice } from "#board/robot";
import type { Lies } from "#board/rows";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { type Box, entries, equal, type Tree } from "#bones/tree";
import Lair from "../../drawings/lair";
import NightPost from "../../drawings/night-post";
import OneChat from "../../drawings/one-chat";
import Settings from "../../drawings/settings";

vi.setConfig({ testTimeout: 60_000 });

const EMPTY: Tree = { boxes: [], arrows: [] };
const APP = readText(readFileSync(new URL("app.txt", import.meta.url), "utf8")).tree;
const DEMOS: readonly (readonly [string, Tree])[] = [
  ["a lair", Lair],
  ["the night post", NightPost],
  ["one chat", OneChat],
  ["the settings", Settings],
  ["an app", APP],
  ["an app with a sidebar in two states", readText(SIGNED).tree],
];

const sizeOf: Lies["sizeOf"] = (page, tree) => {
  const { wide = 390, high = 844 } = tree.boxes.find(({ name }) => name === page) ?? {};
  return { wide, high };
};
const on = (tree: Tree): Lies => ({ tree, places: new Map(), notes: [], sizeOf });
/** Far from all pages. */
const HERE: Target = { at: [-9000, -9000] };
/** What a text does on this board. It has to do something. */
function draws(tree: Tree, text: string, target = HERE, own?: string): Drawn {
  const made = pasted(on(tree), text, target, () => "note", own);
  if ("says" in made) {
    throw new Error(`${made.says}\n${text}`);
  }
  return made;
}
/** The board after that. All of it can be done and taken back. */
function after(tree: Tree, { changes }: Drawn, what = ""): Tree {
  const { tree: next, wrong, did } = change(tree, changes);
  expect(wrong, what).toEqual([]);
  const back = [...did].reverse().flatMap((one) => one.back);
  expect(equal(change(next, back).tree, tree), what).toBe(true);
  return next;
}
/** Somebody can write it down and read it again. */
function readsAgain(tree: Tree, what: string): void {
  const again = readText(writeText(tree));
  expect(lostIn(again.wrong), what).toEqual([]);
  expect(equal(again.tree, tree), what).toBe(true);
}

const seenOf = (tree: Tree, page: string): ReadonlyMap<string, string> =>
  lookOf(tree, entryAt(tree, page)?.box as Box);
/** What one sees of a page, whatever it's called. In a back end, a box says its name. */
function looks(tree: Tree, page: string): unknown {
  return [...seenOf(tree, page)].map(([over, look]) => {
    const [isThere, x, y, w, h, words, cells] = JSON.parse(look) as unknown[][];
    const [[own, , ...facts] = [], ...others] = cells as unknown[][];
    const said = words?.map((one, k) => (k === 0 ? String(one).replace(page, "") : one));
    return [over.slice(page.length), own, facts, others, said, isThere, x, y, w, h];
  });
}

it.each(DEMOS)("each page of %s looks the same on an empty board", (_, tree) => {
  for (const { name } of tree.boxes) {
    const text = clipOf(tree, name);
    const next = after(EMPTY, draws(EMPTY, text), name);
    // It's all that is there, and it says the same again.
    expect(next.boxes.map((box) => box.name)).toEqual([name]);
    expect(clipOf(next, name)).toBe(text);
    expect(looks(next, name), name).toEqual(looks(tree, name));
  }
});

it.each(DEMOS)("each box of %s says the same on an empty board", (_, tree) => {
  // An app has a thousand of them. Every third one is enough there.
  for (const { path, box } of entries(tree).filter((_one, k) => tree !== APP || k % 3 === 0)) {
    const text = clipOf(tree, path);
    const { changes } = draws(EMPTY, text, HERE, clipHere(tree, path));
    const [first, ...others] = clipOf(change(EMPTY, changes).tree, box.name).split("\n");
    const [was, ...before] = text.split("\n");
    expect(others, path).toEqual(before);
    // On an empty board there is nothing that it could lie over.
    expect(first, path).toBe(
      box.over === undefined
        ? was
        : was?.replace(/(: |, )over [^,]+/, "").replace(/^([^:,]+), /, "$1: "),
    );
  }
});

it.each(DEMOS)("each page of %s stands beside itself and looks the same", (_, tree) => {
  for (const { name } of tree.boxes) {
    const made = draws(tree, clipOf(tree, name), HERE, clipHere(tree, name));
    const next = after(tree, made, name);
    readsAgain(next, name);
    const again = made.picks ?? "";
    expect(next.boxes.map((box) => box.name)).toEqual([
      ...tree.boxes.map((box) => box.name),
      again,
    ]);
    // It still repeats the same parts, and doesn't bring any of its own.
    const count = (page: string): number =>
      entries(next).filter(({ path }) => path.startsWith(`${page}.`)).length;
    expect(count(again), name).toBe(count(name));
    expect(looks(next, again), name).toEqual(looks(tree, name));
    for (const { name: other } of tree.boxes) {
      const isSame = [...seenOf(tree, other)].every(
        ([over, seen]) => seenOf(next, other).get(over) === seen,
      );
      expect(isSame, `${other} beside a second ${name}`).toBe(true);
    }
  }
});

it("knows what is outside of a box that is called like its page", () => {
  const { tree } = readText(`Home: screen, 390 x 844
  Home: 300 high
    Hint: 100 wide, over Home.Box, left
    Note: over Hint, right of Home.Box
  Box: 100 high
`);
  expect(clipOf(tree, "Home.Home")).toBe(`Home: 300 high
  Hint: 100 wide, over Home, left
  Note: over Hint
`);
});

it("brings a part along in which something stands at a box of the copy", () => {
  const { tree, wrong } = readText(`Home: screen, 390 x 844
  Card
    Who: text "Ada"
    Bar: same as Bar
Bar: row
  More: button
  Menu: over More, below Home.Card.Who
`);
  expect(wrong).toEqual([]);
  expect(clipOf(tree, "Home.Card")).toBe(`Card
  Who: text "Ada"
  Bar: row
    More: button
    Menu: over More, below Who
`);
});

it("goes out alone, although something stands beside it that shows the same", () => {
  const { tree, wrong } = readText(`Shop: service
  Orders: service
    Log: same as Log
  Lines: files, 40 high
  Mail: same as Log, right of Orders
Log: same as Shop.Lines
`);
  expect(wrong).toEqual([]);
  expect(clipOf(tree, "Shop.Orders")).toBe("Orders: service\n  Log: files, 40 high\n");
});

it("lets nothing on a page that comes along stand at a box that no page can show any more", () => {
  const { tree, wrong } = readText(`Shop: screen, 390 x 844
  Log: service
  Card: 20 high, over Shop.Log
    Tip: text "New", right of Side.Store.Lines
Side
  Store: database
    Lines: job
      Log: same as Shop.Log
`);
  expect(wrong).toEqual([]);
  // Alone, the store is a part of a back end, and no part for pages like the one that it stood in.
  const text = clipOf(tree, "Side.Store");
  expect(readText(text).wrong).toEqual([]);
  expect(text).toBe("Store: database\n  Lines: job\n    Log: service\n");
});

it("any box of any drawing goes out and comes in, here and elsewhere", () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const dice = new Dice(seed);
    const tree = anyTree(dice, seed);
    const other = seed % 3 === 0 ? tree : oddTree(dice);
    const { path } = dice.pick(entries(tree));
    const into = dice.next() < 0.5 ? dice.pick(entries(other)).path : undefined;
    const target: Target = { at: [dice.from(-900, 900), dice.from(-900, 900)], into };
    const [plain, own] = [clipOf(tree, path), clipHere(tree, path)];
    const made = pasted(on(other), plain, target, () => "note", own);
    expect(made, `${seed}: ${plain}`).not.toHaveProperty("says");
    const what = `${seed}: ${path}, into ${into}\n${plain}`;
    const next = after(other, made as Drawn, what);
    if (seed % 5 === 0) {
      // That takes longer than all the rest.
      readsAgain(next, what);
    }
  }
});
