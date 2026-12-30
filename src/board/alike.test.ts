// The same box on several pages: which of them say the same, and what becomes of a page once it shows a part instead of its
// own copy.
import { expect, it, vi } from "vitest";
import { type Alike, alikeTo, showThere } from "#board/alike";
import { Copy } from "#board/copy";
import { copiesOf } from "#board/copy-of";
import { canLift, lift } from "#board/lift";
import { lookAt, lookOf } from "#board/looks";
import { othersIn } from "#board/presses";
import { oddTree, withFields, withSame } from "#board/drawings";
import { Dice } from "#board/robot";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, equal, type Facts, isForPages, KINDS, PLACES, type Tree } from "#bones/tree";
import { randomMenu } from "../../demo/same/random";
import YourChats from "../../drawings/your-chats";

vi.setConfig({ testTimeout: 60_000 });

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const pathsLike = (tree: Tree, path: string): readonly string[] =>
  alikeTo(tree, path).map((one) => one.path);

/** A card on its own page, and what another page has instead of it. */
const withOther = (other: string): Tree =>
  read(`Home: screen
  Card: row, 200 wide
    Face: picture, 40 x 40
    Who: text "Ada", rest
    More: button
Other: screen
${other.replace(/^/gm, "  ")}
`);
it.each<[what: string, other: string, isAlike: boolean]>([
  [
    "with another name, size and place",
    `Person: row, 300 x 90, right, only in ready
  Face: picture, 40 x 40
  Who: text "Ada", rest
  More: button`,
    true,
  ],
  [
    "with other words",
    `Card: row, 200 wide
  Face: picture, 40 x 40
  Who: text "Ben", rest
  More: button`,
    false,
  ],
  [
    "in another order",
    `Card: row, 200 wide
  Who: text "Ada", rest
  Face: picture, 40 x 40
  More: button`,
    false,
  ],
  [
    "below each other",
    `Card: 200 wide
  Face: picture, 40 x 40
  Who: text "Ada", rest
  More: button`,
    false,
  ],
  [
    "with another size inside",
    `Card: row, 200 wide
  Face: picture, 48 x 48
  Who: text "Ada", rest
  More: button`,
    false,
  ],
  [
    "with one more in it",
    `Card: row, 200 wide
  Face: picture, 40 x 40
  Who: text "Ada", rest
  More: button
  Less: button`,
    false,
  ],
])("a box %s", (_, other, isAlike) => {
  const tree = withOther(other);
  const name = /^\w+/.exec(other)?.[0] ?? "";
  expect(pathsLike(tree, "Home.Card")).toEqual(isAlike ? [`Other.${name}`] : []);
});

it("knows fields apart that have other lines. How high a page makes one is its own", () => {
  const field = (name: string, says: string): string => `${name}: screen
  Say: field "Write"${says}
`;
  const tree = read(
    [
      field("Home", ", up to 5 lines"),
      field("Shop", ", 300 wide, up to 5 lines, right"),
      field("Cart", ", 5 lines"),
      field("Pay", ""),
      field("Plain", ", 90 high"),
    ].join(""),
  );
  expect(pathsLike(tree, "Home.Say")).toEqual(["Shop.Say"]);
  expect(pathsLike(tree, "Pay.Say")).toEqual(["Plain.Say"]);
});

it("says what is on in only one of them, and an empty box counts by the name that somebody has chosen", () => {
  const tree = read(`Home: screen
  Nav
    First: link "Chats", on
    Second: link "People"
  Box: 40 high
  Hero: 200 high
People: screen
  Nav
    First: link "Chats"
    Second: link "People", on
  Box: 40 high
  Hero: 90 high
  Main: 200 high
`);
  expect(alikeTo(tree, "Home.Nav")).toEqual([{ path: "People.Nav", on: ["link", "link"] }]);
  expect(pathsLike(tree, "Home.Box")).toEqual([]);
  expect(pathsLike(tree, "Home.Hero")).toEqual(["People.Hero"]);
});

it("means the boxes of each page, and only the outermost one that says the same", () => {
  const tree = read(`Home: screen
  Side
    More: button
    Menu: over Home, below Home.Side.More
      Leave: button
  In
    In
      Go: button
Other: screen
  Side
    More: button
    Menu: over Other, below Other.Side.More
      Leave: button
  In
    In
      Go: button
`);
  expect(pathsLike(tree, "Home.Side")).toEqual(["Other.Side"]);
  expect(pathsLike(tree, "Home.In")).toEqual(["Other.In"]);
  // Nothing that is in the box itself, and nothing around it.
  expect(pathsLike(tree, "Home.In.In")).toEqual(["Other.In.In"]);
});

it("knows two boxes apart that show other parts, and takes each page for its own", () => {
  const page = (name: string, part: string, over = name): string => `${name}: screen
  Side
    Face: same as ${part}
    Sure: over ${over}, middle
      Yes: button
`;
  const parts = "Round: 40 x 40\nSquare: 40 x 40\n";
  const others = [page("Shop", "Square"), page("Cart", "Round"), page("Pay", "Shop")];
  const tree = read(page("Home", "Round") + others.join("") + parts);
  // Only the cart shows the same face, and its dialog lies over its own page.
  expect(pathsLike(tree, "Home.Side")).toEqual(["Cart.Side"]);
  expect(pathsLike(tree, "Pay.Side")).toEqual([]);
});

/** The presses that lead elsewhere now. One without an arrow can have got that of the others. */
const ledElsewhere = (before: Tree, after: Tree): readonly unknown[] =>
  othersIn(before, after).filter(({ was }) => was !== undefined);

interface Shown {
  readonly middle: Tree;
  readonly next: Tree;
  /** What showed the same, and shows the part now. */
  readonly all: readonly Alike[];
}
/** Makes a part of this box, and lets these show it as well. */
function shown(tree: Tree, path: string): Shown {
  const { changes = [], part = "" } = lift(tree, path) ?? {};
  const middle = change(tree, changes).tree;
  const all = alikeTo(middle, part);
  const copy = new Copy("a", middle);
  const made = showThere(
    middle,
    all.map((one) => ({ path: one.path, part })),
  );
  expect(copy.make(made.changes).wrong).toEqual([]);
  const next = copy.shown;
  if (all.length > 0) {
    copy.undo();
  }
  expect(equal(copy.shown, middle), "one undo takes all of it back").toBe(true);
  return { middle, next, all };
}
it("keeps the size and the place of each of them", () => {
  const { next } = shown(
    read(`Home: screen
  Card: row, 200 x 60
    Who: text "Ada"
Other: screen
  Person: row, 300 x 60, right
    Who: text "Ada"
Third: screen
  Card: row, 200 wide
    Who: text "Ada"

Other.Person.Who -> Home: opens
Third.Card.Who -> Home: opens
`),
    "Home.Card",
  );
  // One of them says nothing about its height, so the part can't say it either.
  expect(writeText(next)).toBe(`Home: screen
  Card: same as Card, 60 high

Other: screen
  Person: same as Card, 300 x 60, right

Third: screen
  Card: same as Card
Card: 200 wide, row
  Who: text "Ada"

Who -> Home: opens
`);
});

it("lets nothing look different, in 300 drawings in which pages are there several times", () => {
  let [count, found] = [0, 0];
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    let tree = randomMenu(seed, seed % 2 === 0);
    const { path } = dice.pick(entries(tree).filter((one) => canLift(tree, one.path)));
    for (const page of tree.boxes.slice(0, 2)) {
      for (let k = 0; k < 2; k++) {
        tree = change(tree, copiesOf(tree, [page.name]).changes).tree;
      }
    }
    const { middle, next } = shown(tree, path);
    const again = readText(writeText(next));
    expect(again.wrong, `${seed}`).toEqual([]);
    expect(equal(again.tree, next), `${seed}`).toBe(true);
    for (const page of middle.boxes.filter((one) => !isForPages(one))) {
      const others = [...lookOf(middle, page)].filter(
        ([over, seen]) => seen !== lookAt(next, page.name, over),
      );
      expect(
        others.map(([over]) => over),
        `${seed}: ${page.name}, a part of ${path}`,
      ).toEqual([]);
    }
    expect(ledElsewhere(middle, next), `${seed}: a part of ${path}`).toEqual([]);
    count += 1;
    found += entries(next).filter(({ box }) => box.same !== undefined).length;
  }
  expect(count).toBe(300);
  expect(found).toBeGreaterThan(600);
});

it("does it with a sidebar that has a menu over one of its own boxes, and arrows in it", () => {
  const twice = change(YourChats, copiesOf(YourChats, ["Your chats", "Your chats phone"]).changes);
  const { next } = shown(twice.tree, "Your chats.Sidebar");
  const lines = writeText(next).split("\n");
  // The page for a phone has it from the other one, and now it has it from the part.
  expect(lines.filter((line) => line.startsWith("  Sidebar:"))).toEqual([
    "  Sidebar: same as Sidebar",
    "  Sidebar: same as Sidebar, over Your chats phone, left",
    "  Sidebar: same as Sidebar",
    "  Sidebar: same as Sidebar, over Your chats phone 2, left",
  ]);
  expect(lines.filter((line) => line.includes("User menu") && line.includes("->"))).toEqual([
    "User -> User menu: opens",
    "Sign Out -> User menu: closes",
  ]);
  const { tree, wrong } = change(next, [
    { do: "set", box: "Sidebar.Brand.Quickdraw", facts: { words: "The lamp shop" } },
  ]);
  expect(wrong).toEqual([]);
  for (const page of ["Your chats", "Your chats 2"]) {
    expect(lookAt(tree, page), page).toContain("The lamp shop");
  }
});

it("never gets stuck, whatever lies over what in there, and lets every press lead where it led, in 600 odd drawings", () => {
  let count = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const dice = new Dice(seed);
    const odd = withSame(dice, oddTree(dice));
    let tree = seed % 2 === 0 ? odd : withFields(dice, odd);
    const some = entries(tree).filter(({ path }) => canLift(tree, path));
    const large = some.filter(({ box }) => (box.inside?.length ?? 0) > 1);
    if (large.length === 0) {
      continue;
    }
    const { path } = dice.pick(large);
    for (const { name } of tree.boxes.slice(0, 2)) {
      tree = change(tree, copiesOf(tree, [name]).changes).tree;
    }
    const { changes = [], part = "" } = lift(tree, path) ?? {};
    const middle = change(tree, changes).tree;
    const all = alikeTo(middle, part).map((one) => ({ path: one.path, part }));
    if (all.length > 0) {
      const made = showThere(middle, all).changes;
      expect(made.length, `${seed}`).toBeGreaterThan(0);
      const { tree: next, wrong } = change(middle, made);
      expect(wrong, `${seed}`).toEqual([]);
      expect(entryAt(next, all[0]?.path ?? "")?.box.same, `${seed}`).toBe(part);
      expect(ledElsewhere(middle, next), `${seed}: ${path}`).toEqual([]);
      count += 1;
    }
  }
  expect(count).toBeGreaterThan(120);
});

/** One thing that somebody could change in a box. */
function anyChange(dice: Dice, tree: Tree, box: string, into: string): Change {
  const any = (): string => dice.pick(entries(tree)).path;
  const facts: readonly Facts[] = [
    ...[{ words: "x" }, { kind: dice.pick(KINDS) }, { row: true }, { wide: 40 }, { high: 40 }],
    ...[{ many: true }, { rest: true }, { scrolls: true }, { disabled: true }, { on: true }],
    ...[{ at: dice.pick(PLACES) }, { onlyIn: "empty" }, { example: true }, { over: any() }],
    ...[{ same: "Round" }, { same: "Square" }, { near: [{ side: "below", to: any() }] }],
    ...[{ placed: true }],
  ] as const;
  return dice.pick<Change>([
    ...facts.map((one): Change => ({ do: "set", box, facts: one })),
    ...([
      { do: "rename", box, name: "Other" },
      { do: "remove", box },
    ] as const),
    { do: "move", box, into, place: "last" },
  ]);
}
it("says of no box that it's the same when one would see a difference, in 600 copies with a change", () => {
  let [same, other] = [0, 0];
  for (let seed = 1; seed <= 600; seed++) {
    const dice = new Dice(seed);
    const parts = ["Round", "Square"].map(
      (name): Change => ({
        ...{ do: "add", box: { name, wide: 40, high: name === "Round" ? 40 : 80 } },
      }),
    );
    const any = seed % 2 === 0 ? withSame(dice, oddTree(dice)) : randomMenu(seed, false);
    const odd = seed % 4 < 2 ? any : withFields(dice, any);
    let tree = change(odd, parts).tree;
    const some = entries(tree).filter((one) => canLift(tree, one.path));
    if (some.length === 0) {
      continue;
    }
    const { path } = dice.pick(some);
    const [page = ""] = path.split(".");
    const shows: Change = { do: "add", into: path, box: { name: "Shows", same: "Round" } };
    tree = change(tree, [shows]).tree;
    const { changes, boxes } = copiesOf(tree, [page]);
    tree = change(tree, changes).tree;
    const own = `${boxes.get(page)}${path.slice(page.length)}`;
    const { path: at } = dice.pick(entries(tree).filter((one) => one.path.startsWith(own)));
    tree = change(tree, [anyChange(dice, tree, at, own)]).tree;
    const { middle, next, all } = shown(tree, path);
    if (all.length === 0) {
      other += 1;
      continue;
    }
    same += 1;
    for (const one of all.some(({ on }) => on.length > 0) ? [] : middle.boxes) {
      for (const over of isForPages(one) ? [] : lookOf(middle, one).keys()) {
        const [was, is] = [middle, next].map((now) => seenOn(now, one.name, over));
        expect(is, `${seed}: ${one.name} ${over}, a part of ${path}`).toEqual(was);
      }
    }
  }
  expect(same).toBeGreaterThan(80);
  expect(other).toBeGreaterThan(200);
});
/** What one sees there, and nothing of what isn't there. */
function seenOn(tree: Tree, page: string, over: string): readonly unknown[] {
  const [isThere = [], ...facts] = JSON.parse(lookAt(tree, page, over)) as unknown[][];
  return isThere.flatMap((is, k) => (is === true ? [facts.map((one) => one[k])] : []));
}
