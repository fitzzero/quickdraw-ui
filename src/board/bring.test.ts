// A look of a part that a hand puts into a page.
import { expect, it } from "vitest";
import { Bringing } from "#board/bring";
import { anyTree, partWithStates } from "#board/drawings";
import { MEANS } from "#board/fixture";
import { isLikeLook } from "#board/keep-only";
import { type Laid, layPage, type Means, numberOf, pathOf, rectOf } from "#board/lay";
import { layLook, looksOn } from "#board/library";
import type { Carry, Reading } from "#board/reading";
import type { Point } from "#board/rect";
import { Dice } from "#board/robot";
import { handWith, type Taken, takenFrom } from "#board/taken";
import { NO_STATES } from "#board/states";
import { entryAt, find, whole } from "#bones/address";
import { change } from "#bones/change";
import { statesWithin } from "#bones/shown-as";
import { readText, writeText } from "#bones/text";
import {
  asOf,
  entries,
  equal,
  type Facts,
  isForPages,
  isSame,
  packedStates,
  type Tree,
} from "#bones/tree";
import { randomTable } from "../../demo/same/random";

const read = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const APP = `Welcome: screen, 900 x 600, row
  Main: rest
    Hello: title
    Hint: text
Chats: screen, 900 x 600
  Head: 60 high
  Side: 200 high
Side: 240 x 500
  Me: button "Ben", only in signed in
  Sign in: button, only in signed out
  List: rest
    Bed: link, many, only in filled
    None: text, only in empty
`;
const bringTo = (laid: Laid, taken: Taken, carry: Omit<Carry, "box">): Reading | undefined => {
  const reading = new Bringing(laid, taken).at(carry);
  return reading === "later" ? undefined : reading;
};
/** Lets go of this look at a point of a page. */
function dropped(tree: Tree, says: string, page: string, hand: Point): Reading | undefined {
  const look = looksOn(tree, "Side").find((one) => one.says === says) ?? { states: NO_STATES };
  const taken = takenFrom(tree, "Side", look);
  const { wide, high } = rectOf(layPage(tree, "Side", MEANS).part, 0);
  const rect = { x: hand[0] - 20, y: hand[1] - 20, wide, high };
  return bringTo(layPage(tree, page, MEANS), taken, { at: hand, rect, slack: 9 });
}
function after(tree: Tree, { changes }: Reading): Tree {
  const { tree: next, wrong, did } = change(tree, changes);
  expect(wrong).toEqual([]);
  const back = [...did].reverse().flatMap((one) => one.back);
  expect(equal(change(next, back).tree, tree)).toBe(true);
  return next;
}
const linesOf = (tree: Tree, reading: Reading | undefined): readonly string[] =>
  reading
    ? writeText(after(tree, reading))
        .split("\n")
        .filter((line) => line.includes("same as"))
    : [];

it("puts a part into a page, always in the state that one has seen", () => {
  const tree = read(APP);
  const inWelcome = (look: string): readonly string[] =>
    linesOf(tree, dropped(tree, look, "Welcome", [6, 30]));
  expect(inWelcome("signed out")).toEqual(["  Side: same as Side, as signed out"]);
  expect(inWelcome("empty")).toEqual(["  Side: same as Side, as empty"]);
  // The usual look says nothing about that, and code does.
  expect(inWelcome("")).toEqual(["  Side: same as Side"]);
});
it("gives it another name where that one is taken, and all others keep theirs", () => {
  const tree = read(APP);
  const reading = dropped(tree, "signed out", "Chats", [400, 590]);
  expect(linesOf(tree, reading)).toEqual([
    expect.stringMatching(/^ {2}Side 2: same as Side, as signed out/),
  ]);
  expect(reading?.box).toBe("Chats.Side 2");
  // The page that only the hand knows gets another name as well where somebody has one like that.
  const other = read(APP.replace("Welcome:", "Hand:"));
  expect(linesOf(other, dropped(other, "signed out", "Hand", [6, 30]))).toEqual([
    "  Side: same as Side, as signed out",
  ]);
});
const [SIDE, BAR] = [
  "Side: 240 wide\n  Go: link\n  Rest: rest\n",
  "Bar: row\n  Logo: picture, 32 x 32\n  Go: button\n",
];
const ROW = "Page: screen, 900 x 600, row\n  Main: rest\n    Hello: title\n";
const COLUMN = `Page: screen, 900 x 600
  Head: 56 high, row
    Name: title, rest
  Main: rest
    Hello: title
`;
const EMPTY = "Page: screen, 900 x 600\n";
const SIZES: Readonly<Record<string, readonly [wide: number, high: number]>> = {
  ...{ Side: [240, 576], Bar: [876, 56], Card: [240, 200], Half: [600, 576] },
};
/** The page once somebody has let go of this part there, where its upper left corner hangs at this point. */
function pageWith(page: string, part: string, [x, y]: Point): string {
  const tree = read(page + part);
  const name = tree.boxes[1]?.name ?? "";
  const [wide, high] = SIZES[name] ?? [0, 0];
  const reading = bringTo(
    layPage(tree, "Page", MEANS),
    { part: name, as: undefined },
    { at: [x + wide / 2, y + high / 3], rect: { x, y, wide, high }, slack: 9 },
  );
  return reading ? (writeText(after(tree, reading)).split(/\n(?=\S)/)[0] ?? "") : "";
}
it("puts a sidebar or a bar at the side of a page that it covers, beside all that is there", () => {
  // The hand has it somewhere in its middle, so half of it can hang outside.
  for (const at of [
    [-100, 40],
    [40, -20],
  ] as const) {
    expect(pageWith(ROW, SIDE, at)).toBe(
      "Page: screen, 900 x 600, row\n  Side: same as Side\n  Main: rest\n    Hello: title",
    );
  }
  expect(pageWith(ROW, SIDE, [720, 60])).toBe(
    "Page: screen, 900 x 600, row\n  Main: rest\n    Hello: title\n  Side: same as Side",
  );
  // Where the page goes on below, all of that stands beside it from now on.
  expect(pageWith(COLUMN, SIDE, [-100, 40])).toBe(`Page: screen, 900 x 600, row
  Side: same as Side
  Column: rest
    Head: 56 high, row
      Name: title, rest
    Main: rest
      Hello: title`);
  expect(pageWith(EMPTY, SIDE, [10, 10])).toBe(
    "Page: screen, 900 x 600\n  Side: same as Side, rest",
  );
  expect(pageWith(COLUMN, BAR, [30, 560])).toBe(`${COLUMN}  Bar: same as Bar`);
  expect(pageWith(ROW, BAR, [30, -20])).toBe(
    "Page: screen, 900 x 600\n  Bar: same as Bar\n  Main: rest\n    Hello: title",
  );
});
it("changes the sidebar that is there on that side, also when the hand is beside it", () => {
  const tree = read(`${ROW}  Side: same as Side\n${SIDE}  Out: only in signed out\n`);
  const reading = bringTo(
    layPage(tree, "Page", MEANS),
    { part: "Side", as: "signed out" },
    { at: [905, 200], rect: { x: 700, y: 10, wide: 240, high: 576 }, slack: 9 },
  );
  expect(linesOf(tree, reading)).toEqual(["  Side: same as Side, as signed out"]);
});
it("puts it where the hand is as long as it covers no side", () => {
  expect(pageWith(ROW, SIDE, [330, 10])).toBe(`${ROW}    Side: same as Side, top middle`);
  // At the edge as well, when it's too short for a sidebar, or takes more than half of the page.
  const [card, half] = ["Card: 240 x 200\n  Go: link\n", "Half: 600 x 576\n  Go: link\n"];
  expect(pageWith(ROW, card, [5, 150])).toBe(`${ROW}    Card: same as Card`);
  expect(pageWith(ROW, half, [5, 12])).toBe(`${ROW}    Half: same as Half`);
});
it("looks for that side a bit at a time, and goes on where it was", () => {
  const laid = layPage(read(COLUMN + SIDE), "Page", MEANS);
  const taken = { part: "Side", as: undefined };
  const rect = { x: -100, y: 40, wide: 240, high: 576 };
  const bringing = new Bringing(laid, taken);
  // Each time, there is only time for one more place.
  const step = (): Reading | "later" | undefined =>
    bringing.at({ at: [20, 200], rect, slack: 9 }, () => true);
  let [found, count] = [step(), 1];
  for (; found === "later" && count < 1000; count++) {
    found = step();
  }
  expect(count).toBeGreaterThan(5);
  const atOnce = bringTo(laid, taken, { at: [20, 200], rect, slack: 9 });
  expect(found).toMatchObject({ box: "Page.Side", changes: atOnce?.changes });
  // From then on it's known, wherever along that side the hand goes.
  expect(step()).toBe(found);
});
it("changes the one that is there already, and brings no second one", () => {
  const tree = read(`${APP}Home: screen, 900 x 600, row
  Rail: same as Side, 260 wide
  Frame: rest
    Again: same as Shown
Shown: same as Side, as signed in
`);
  const lineAfter = (look: string, hand: Point, name: string, from = tree): string | undefined =>
    linesOf(from, dropped(from, look, "Home", hand)).find((line) => line.includes(name));
  expect(lineAfter("signed out", [100, 100], "Rail")).toBe(
    "  Rail: same as Side, as signed out, 260 wide",
  );
  // Also one that shows it through another one.
  expect(lineAfter("empty", [400, 100], "Again")).toBe("    Again: same as Shown, as empty");
  const signed = after(tree, dropped(tree, "signed out", "Home", [100, 100]) as Reading);
  expect(lineAfter("", [100, 100], "Rail", signed)).toBe("  Rail: same as Side, 260 wide");
  // One that is so already stays as it is.
  expect(dropped(signed, "signed out", "Home", [100, 100])?.changes).toEqual([]);
});
it("changes the one that lies on top, and none that isn't there", () => {
  const tree = read(`${APP}Home: screen, 900 x 600
  Side: same as Side, rest
  Ask: same as Side, 400 x 200, over Home, middle
Shop: screen, 900 x 600
  Side: same as Side, only in open
  Main: rest, only in closed
`);
  const boxAt = (page: string, hand: Point, more: Partial<Means>): string | undefined =>
    bringTo(
      layPage(tree, page, { ...MEANS, ...more }),
      { part: "Side", as: "empty" },
      { at: hand, rect: { x: hand[0], y: hand[1], wide: 240, high: 300 }, slack: 9 },
    )?.box;
  // There, one of them covers the other one, once it's open.
  const both: Point = [251, 300];
  expect(boxAt("Home", both, {})).toBe("Home.Side");
  expect(boxAt("Home", both, { over: "Home.Ask" })).toBe("Home.Ask");
  expect(boxAt("Home", [251, 100], { over: "Home.Ask" })).toBe("Home.Side");
  // Right in the corner of a page, where whatever isn't there has no size.
  const closed = new Map([["Shop", { is: "closed" }]]);
  expect(boxAt("Shop", [0, 0], { states: closed })).not.toBe("Shop.Side");
});
it("goes beside a box of the page that it shows itself, and never into that", () => {
  const list = "  List: 300 wide\n    Bed: link\n  Main: rest\n";
  const shows = "Side: 240 wide\n  Again: same as Page.List\n  Rest: rest\n";
  // In there, each of them would show the other one without end.
  for (const at of [-20, 10, 40, 90]) {
    expect(pageWith(`Page: screen, 900 x 600, row\n${list}`, shows, [at, 12])).toBe(
      `Page: screen, 900 x 600, row\n  Side: same as Side\n${list.trimEnd()}`,
    );
  }
});
it("goes into no page that it's in itself, and nobody looks for a place there", () => {
  const tree = read(APP);
  expect(dropped(tree, "signed out", "Side", [100, 100])).toBeUndefined();
  const shows = read(`Page: screen, 900 x 600, row
  Main: rest
Side: 240 wide
  Small: same as Page
  Rest: rest
`);
  const carry = { at: [60, 200], rect: { x: 10, y: 10, wide: 240, high: 576 }, slack: 9 } as const;
  const bringing = new Bringing(layPage(shows, "Page", MEANS), { part: "Side", as: undefined });
  expect(bringing.at(carry, () => true)).toBeUndefined();
});
/** What one sees of the box at this address, by the names from there on. */
const seenIn = ({ page, part }: Laid, path: string): readonly string[] =>
  page.cells
    .filter(({ at }) => part.isThere[at])
    .map(({ at }) => pathOf(page, at))
    .filter((one) => one === path || one.startsWith(`${path}.`))
    .map((one) => one.slice(path.length));
/** The same while it hangs on the hand. */
function inHand(tree: Tree, taken: Taken): readonly string[] {
  const held = handWith(tree, taken);
  return seenIn(layPage(held.tree, held.path.split(".")[0] ?? "", MEANS), held.path);
}
it("says all that holds in a look, and nothing that one doesn't see there", () => {
  const tree = read(`List: 240 wide
  Row: link, many, only in filled
  Gray: 20 high, many, only in loading
  Slow: text "It takes long", only in loading, only in slow
  Off: text "No connection", only in off
  Later: text "As soon as there is one", only in off, only in slow
`);
  const said = looksOn(tree, "List").map((look) => [look.says, takenFrom(tree, "List", look).as]);
  expect(said).toEqual([
    ["", undefined],
    ["loading", "loading"],
    // Alone, "slow" would bring along what is only there without a connection.
    ["loading, slow", ["loading", "slow"]],
    ["off", "off"],
    ["slow, off", ["slow", "off"]],
  ]);
});
it("says each look exactly where every list has states of its own", () => {
  let count = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const tree: Tree = { boxes: [partWithStates(new Dice(seed), "List")], arrows: [] };
    const laid = layPage(tree, "List", MEANS);
    for (const look of looksOn(tree, "List")) {
      const taken = takenFrom(tree, "List", look);
      expect(inHand(tree, taken), `${seed} ${look.says}`).toEqual(
        seenIn(layLook(laid, look), "List"),
      );
      count += look.says.includes(",") ? 1 : 0;
    }
  }
  // Many of them take two states at once.
  expect(count).toBeGreaterThan(100);
});
it("puts no other box into a state that one look has alone", () => {
  const tree = read(`Side: 240 wide
  List: rest
    Gray: 20 high, many, only in loading
    Slow: text "It takes long", only in loading, only in slow
    Row: link, many, only in filled
  Me: button, only in signed in
  Wait: text "One moment", only in loading
`);
  const as = (says: string): Facts["as"] =>
    takenFrom(
      tree,
      "Side",
      looksOn(tree, "Side").find((one) => one.says === says) ?? { states: NO_STATES },
    ).as;
  expect(as("loading")).toBe("loading");
  // With "loading" as well, one would see "One moment" in the place of somebody's name.
  expect(as("loading, slow")).toBe("slow");
});
it("notices what words leave out of a look", () => {
  const tree = read(`Side: 240 wide
  List: rest
    Row: link, many, only in filled
    Gray: 20 high, many, only in loading
  Me: button, only in signed in
  Sign in: button, only in signed out
`);
  const states = new Map([
    ["Side.List", { is: "loading" }],
    ["Side", { is: "signed out" }],
  ]);
  const isLike = (...as: readonly string[]): boolean => isLikeLook(tree, "Side", as, states);
  expect(isLike("loading", "signed out")).toBe(true);
  expect([isLike("loading"), isLike("signed out"), isLike()]).toEqual([false, false, false]);
});
it("says any look as well as words can", () => {
  let [count, other] = [0, 0];
  for (let seed = 1; seed <= 60; seed++) {
    const tree = anyTree(new Dice(seed), seed);
    for (const part of tree.boxes.filter(isForPages)) {
      const laid = layPage(tree, part.name, MEANS);
      const states = [...statesWithin(tree, part)];
      // No words say what lies open on top.
      for (const look of looksOn(tree, part.name).filter(({ open }) => open.length === 0)) {
        const wanted = seenIn(layLook(laid, look), part.name);
        const isLikeIt = (as: Facts["as"]): boolean =>
          isSame(inHand(tree, { part: part.name, as }), wanted);
        count += 1;
        if (!isLikeIt(takenFrom(tree, part.name, look).as)) {
          other += 1;
          // Two boxes can know the same word, and the look has only one of them in that state. Then there are no better words either.
          const all = [...Array(2 ** states.length).keys()].map((k) =>
            packedStates(states.filter((_, n) => (k >> n) % 2 === 1)),
          );
          expect(all.filter(isLikeIt), `${seed} ${part.name} ${look.says}`).toEqual([]);
        }
      }
    }
  }
  expect([count > 200, other < count / 5]).toEqual([true, true]);
});
/** A sidebar, a bar and a form, for whatever random drawing has none. */
const MORE = read(`Rail: 240 x 400
  Go: link
  Rest: rest
  Me: button, only in signed in
  Sign in: button, only in signed out
Top: row
  Logo: picture, 32 x 32
  Me: button, only in signed in
  Sign in: button, only in signed out
Form: 300 wide
  Label: text, for Email
  Email: field
  Bad: text, for Email, only in wrong
Popup: 240 x 500, over Rail.Go
  Open: button, only in signed in
  Sign in: button, only in signed out
`).boxes;
/** Lets go of it there, and looks at all that has to be so after that, whatever page it is. */
function bringThere(tree: Tree, laid: Laid, taken: Taken, hand: Point): Reading | undefined {
  const own = rectOf(layPage(tree, taken.part, MEANS).part, 0);
  const rect = { ...own, x: hand[0] - own.wide / 2, y: hand[1] - own.high / 2 };
  const reading = bringTo(laid, taken, { at: hand, rect, slack: 9 });
  if (!reading) {
    return undefined;
  }
  const next = after(tree, reading);
  // Nothing is left of the page that only the hand knows, and the hand has seen the page as it is now.
  expect(next.boxes.map(({ name }) => name)).toEqual(tree.boxes.map(({ name }) => name));
  const is = layPage(next, laid.page.screen, MEANS);
  expect([is.part.x, is.part.isThere]).toEqual([reading.after.part.x, reading.after.part.isThere]);
  expect(is.part.isThere[numberOf(is.page, reading.box)]).toBe(true);
  const box = entryAt(next, reading.box)?.box;
  // What it shows can say a state itself, and nothing here takes that away. All others are what hung on the hand.
  if (box && isSame(asOf(whole(next, box)), asOf(taken))) {
    expect(seenIn(is, reading.box)).toEqual(inHand(tree, taken));
  }
  return reading;
}
it("never lands a part that lies on top, also at the side of a page", () => {
  const tree = read(`${ROW}Popup: 240 x 500, over Page.Main.Hello
  Open: button, only in signed in
  Sign in: button, only in signed out
`);
  const laid = layPage(tree, "Page", MEANS);
  const taken = { part: "Popup", as: "signed out" } as const;
  for (const [at, x, y] of [
    [[20, 200], -100, 40],
    [[6, 30], 6, 30],
    [[400, 200], 280, 50],
  ] as const) {
    const rect = { x, y, wide: 240, high: 500 };
    expect(bringTo(laid, taken, { at, rect, slack: 9 })).toBeUndefined();
  }
});
it("goes anywhere on any page, and there one sees what hung on the hand", () => {
  let [count, overCount] = [0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const dice = new Dice(seed);
    const any = seed % 3 === 0 ? randomTable(seed) : anyTree(dice, seed);
    const tree = { ...any, boxes: [...any.boxes, ...MORE] };
    const part = dice.pick(tree.boxes.filter(isForPages)).name;
    const taken = takenFrom(tree, part, dice.pick(looksOn(tree, part)));
    const laid = layPage(tree, dice.pick(tree.boxes).name, MEANS);
    const { wide, high } = rectOf(laid.part, 0);
    const hand: Point = [dice.below(Math.max(1, wide)), dice.below(Math.max(1, high))];
    const reading = bringThere(tree, laid, taken, hand);
    if (part === "Popup") {
      expect(reading).toBeUndefined();
      overCount += 1;
    } else if (reading) {
      count += 1;
    }
  }
  expect([count > 60, overCount > 15]).toEqual([true, true]);
});
/** Whatever shows a part of the board on one of its pages, and is to be seen there. */
function* usesOn(tree: Tree): Generator<readonly [path: string, part: string, laid: Laid]> {
  for (const { path, box, parent } of entries(tree)) {
    const part = box.same === undefined ? undefined : find(tree, box.same);
    if (parent && part && !part.parent && isForPages(part.box)) {
      const laid = layPage(tree, path.split(".")[0] ?? "", MEANS);
      if (laid.part.isThere[numberOf(laid.page, path)]) {
        yield [path, part.path, laid];
      }
    }
  }
}
it("changes only the state of whatever box shows the part already, wherever that is", () => {
  let count = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    const tree = anyTree(dice, seed);
    for (const [path, part, laid] of usesOn(tree)) {
      const taken = takenFrom(tree, part, dice.pick(looksOn(tree, part)));
      const { x, y, wide, high } = rectOf(laid.part, numberOf(laid.page, path));
      const reading = bringThere(tree, laid, taken, [x + wide / 2, y + high / 2]);
      // Another one can lie in there, and show the same part.
      const all = reading?.changes ?? [{ do: "nothing" }];
      expect(all.every((one) => one.do === "set" && one.box === reading?.box)).toBe(true);
      count += reading?.box === path ? 1 : 0;
    }
  }
  expect(count).toBeGreaterThan(20);
});
