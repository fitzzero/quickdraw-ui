// Whatever lies over another box or stands at it still does when somebody copies or deletes boxes, such as a menu at its button.
// What stands where only the engine says, so this asks it before and after.
import { expect, it, vi } from "vitest";
import { entryAt, isIn } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, type Tree } from "#bones/tree";
import { clipAll } from "#board/clip-all";
import { copiesOf } from "#board/copy-of";
import { now } from "#board/follow";
import { goneTogether } from "#board/gone-together";
import { pasted } from "#board/paste";
import { Dice } from "#board/robot";
import { type Node, read } from "#engine/nodes";

// On a busy machine, so many drawings take longer than one test usually may.
vi.setConfig({ testTimeout: 60_000 });

const drawn = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const does = (tree: Tree, changes: Parameters<typeof change>[1]): Tree => {
  const { tree: after, wrong } = change(tree, changes);
  expect(wrong).toEqual([]);
  return after;
};
const cloned = (tree: Tree, names: readonly string[]): string =>
  writeText(does(tree, copiesOf(tree, names).changes));
const without = (tree: Tree, names: readonly string[]): string =>
  writeText(does(tree, goneTogether(tree, names).changes));

/** The page of a phone borrows the button and the menu of the one for a desk. */
const APP = `Desk: screen, 1280 x 800
  User: button
  Users: 200 wide, over Desk, below Desk.User
    Out: button

Phone: screen, 390 x 844
  User: same as Desk.User
  Users: same as Desk.Users
`;

it("copies a menu together with its button, and the new one opens at the new button", () => {
  const app = drawn(APP);
  expect(cloned(app, ["Desk.User", "Desk.Users"])).toContain(
    "  Users 2: 200 wide, over Desk, below User 2\n",
  );
  // Nobody has said there where a borrowed one stands. So the copy has to.
  expect(cloned(app, ["Phone.Users", "Phone.User"])).toContain(
    "  Users 2: same as Desk.Users, below User 2\n",
  );
  // Alone, it opens at the same button as the first one, and the other way round a button takes no menu along.
  expect(cloned(app, ["Phone.Users"])).toContain("  Users 2: same as Desk.Users\n");
  expect(cloned(app, ["Phone.User"])).toContain(
    "  User 2: same as Desk.User\n  Users: same as Desk.Users\n",
  );
});

it("says which menu stands at nothing any more, although its page still shows the button", () => {
  const page = (name: string): string => `${name}: screen, 390 x 844
  Bar: same as Bar
  Menu: over ${name}, below Bar.More
    Out: button
`;
  const bar = "Bar: row\n  More: button\n";
  const saysWithout = (tree: Tree, name: string): string | undefined =>
    goneTogether(tree, [name]).says;
  const stands = `Everything on "Bar" stands on "Home" now, where it's still needed.`;
  // With one page, the menu goes along with its button. Any other page can't say where that is now.
  expect(saysWithout(drawn(page("Home") + bar), "Bar")).toBe(stands);
  expect(saysWithout(drawn(page("Home") + page("Shop") + bar), "Bar")).toBe(
    `${stands} "Menu" on "Shop" stands at nothing any more.`,
  );
  expect(saysWithout(drawn(page("Home") + page("Shop") + page("Cart") + bar), "Bar")).toBe(
    `${stands} "Menu" on "Shop" and 1 more stand at nothing any more.`,
  );
  // Whoever deletes the button itself knows that, and so does whoever deletes the page.
  const both = drawn(page("Home") + page("Shop") + bar);
  expect(saysWithout(both, "Bar.More")).toBeUndefined();
  expect(saysWithout(both, "Shop")).toBeUndefined();
});

it("deletes what others have borrowed, and leaves their menu at its button, in whichever order", () => {
  const app = drawn(APP);
  const phone = `Phone: screen, 390 x 844
  User: button
  Users: 200 wide, over Phone, below User
    Out: button
`;
  for (const names of [["Desk.User", "Desk.Users"], ["Desk.Users", "Desk.User"], ["Desk"]]) {
    expect(without(app, names), names.join()).toContain(phone);
  }
  // Also when only the menu goes, and its button is still a borrowed one.
  expect(without(app, ["Desk.Users"])).toContain(`  User: same as Desk.User
  Users: 200 wide, over Phone, below Phone.User
`);
  // Without its button, a menu stands at nothing.
  expect(without(app, ["Phone.User"])).toContain("Phone: screen, 390 x 844\n  Users: same as");
});

/** Where one sees a box, by the names around it. One in a borrowed part has such a path as well, but no address. */
const pathOf = ({ within, box: { name } }: Node): string =>
  within ? `${pathOf(within)}.${name}` : name;
interface Tie {
  readonly path: string;
  readonly over: string;
  /** Each side of the box that it stands at, and that box. */
  readonly near: readonly (readonly [side: string, to: string])[];
}
/** Whatever lies on top of a page there, and where. */
const tiesIn = (tree: Tree): ReadonlyMap<string, Tie> =>
  new Map(
    tree.boxes
      .flatMap((page) => read(tree, page, undefined).nodes)
      .filter(({ carrier }) => carrier)
      .map((node) => {
        const over = node.carrier ? pathOf(node.carrier) : "";
        const near = node.beside.map(({ near: one, to }) => {
          return [`${one.by ?? ""} ${one.side}`, pathOf(to.node)] as const;
        });
        return [pathOf(node), { path: pathOf(node), over, near }];
      }),
  );

const PARTS = ["Bar", "Kind", "Menu", "More"] as const;
/** A page with two menus at some of its boxes, and one or two pages that borrow some of that. */
function appFor(dice: Dice): Tree {
  const near = dice.pick(["below", "above", "right of", "left of", "20 below"]);
  const lines = [
    ...["Desk: screen, 1280 x 800", "  Bar: row", "    A: button", "    B: button"],
    ...["  Kind: button", `  Menu: over Desk, below Desk.${dice.pick(["Bar.A", "Kind"])}`],
    ...["    Out: button", "    Next: button"],
    `  More: over ${dice.pick(["Desk", "Desk.Bar"])}, ${near} Desk.${dice.pick(["Kind", "Bar.B", "Menu.Next"])}`,
    "    Yes: button",
  ];
  const has = new Map<string, readonly string[]>([["Desk", PARTS]]);
  for (const page of ["Phone", "Watch"].slice(0, 1 + dice.below(2))) {
    lines.push(`${page}: screen, 390 x 844`);
    const own = dice.shuffle(PARTS).filter(() => dice.next() < 0.75);
    for (const part of own) {
      const homes = [...has].filter(([, parts]) => parts.includes(part));
      lines.push(`  ${part}: same as ${dice.pick(homes)[0]}.${part}`);
    }
    has.set(page, own);
  }
  return drawn(lines.join("\n"));
}
/** Some boxes of a page, or some pages, in any order. None of them lies in another one. */
function someOf(dice: Dice, tree: Tree): readonly string[] {
  const inIt = entries({ boxes: [dice.pick(tree.boxes)], arrows: [] }).slice(1);
  const isInPage = dice.next() < 0.7 && inIt.length > 1;
  const all = isInPage ? inIt.map(({ path }) => path) : tree.boxes.map(({ name }) => name);
  const some = dice.shuffle(all).slice(0, 1 + dice.below(4));
  return some.filter((path) => !some.some((one) => one !== path && isIn(path, one)));
}
/** `nowAt` says which box one is after that, and nothing for one that it isn't about. */
function expectTied(
  [before, after]: readonly [Tree, Tree],
  what: string,
  nowAt: (path: string) => string | undefined,
  /** The same for a box that something stands at. */
  toAt = nowAt,
): number {
  const is = tiesIn(after);
  // In a borrowed part, a box has no address of its own, and nobody can say that something stands at that one.
  const canSay = (path: string | undefined): path is string =>
    path !== undefined && entryAt(after, path) !== undefined;
  let count = 0;
  for (const { path, over, near } of tiesIn(before).values()) {
    const at = nowAt(path);
    const to = near.flatMap(([side, one]) => {
      const there = toAt(one);
      return there === undefined ? [] : [[side, there] as const];
    });
    if (canSay(at) && to.every(([, one]) => canSay(one))) {
      expect(is.get(at)?.near, `${path} ${what}`).toEqual(to);
      count += to.length;
      const under = toAt(over);
      if (canSay(under)) {
        expect(is.get(at)?.over, `${path} ${what}`).toBe(under);
      }
    }
  }
  return count;
}

it("leaves every tie of every drawing as it was, whatever somebody copies, pastes or deletes", () => {
  const counts = { copied: 0, pasted: 0, deleted: 0 };
  for (let seed = 1; seed <= 500; seed++) {
    const dice = new Dice(seed);
    const tree = appFor(dice);
    const names = someOf(dice, tree);
    const what = `${names.join()} on ${seed}`;

    const isOne = (path: string): boolean => names.some((one) => isIn(path, one));
    /** Every copy of them by the box that it's a copy of. */
    const copies = (pairs: ReadonlyMap<string, string>) =>
      [
        (path: string) => (isOne(path) ? now(path, pairs) : undefined),
        (path: string) => now(path, pairs),
      ] as const;

    const { changes, boxes } = copiesOf(tree, names);
    const twice = does(tree, changes);
    counts.copied += expectTied([tree, twice], `copied: ${what}`, ...copies(boxes));
    // And the first ones stay as they are.
    expectTied([tree, twice], `beside a copy of ${what}`, (path) => path);

    const gone = change(tree, goneTogether(tree, names).changes);
    expect(gone.wrong).toEqual([]);
    counts.deleted += expectTied([tree, gone.tree], `without ${what}`, (path) =>
      isOne(path) ? undefined : now(path, gone.moved),
    );

    if (names.length > 1 && names.every((name) => name.includes("."))) {
      const sizeOf = (): { wide: number; high: number } => ({ wide: 390, high: 844 });
      const { plain, own } = clipAll({ shown: tree, notes: new Map() }, [], names, sizeOf);
      const lies = { tree, places: new Map(), notes: [], sizeOf };
      const [into = ""] = names;
      const made = pasted(lies, plain, { at: [0, 0], into, behind: into }, () => "", own);
      const paths = "changes" in made ? (made.takes ?? []) : [];
      const from = entries(tree).flatMap(({ path }) => (names.includes(path) ? [path] : []));
      expect(paths, what).toHaveLength(from.length);
      const pairs = new Map(from.map((path, k) => [path, paths[k] ?? ""]));
      const after = "changes" in made ? does(tree, made.changes) : tree;
      counts.pasted += expectTied([tree, after], `pasted: ${what}`, ...copies(pairs));
    }
  }
  expect(Math.min(...Object.values(counts))).toBeGreaterThan(100);
});

// --- the texts of fields

const FIELDS = `Desk: screen, 1280 x 800
  Mail label: text "Mail", for Mail
  Mail: field
  Mail fault: text "No address", for Mail, only in wrong
`;
it("copies a text together with its field, and alone it's for nobody", () => {
  const desk = drawn(FIELDS);
  expect(cloned(desk, ["Desk.Mail fault", "Desk.Mail"])).toBe(`${FIELDS}  Mail 2: field
  Mail fault 2: text "No address", for Mail 2, only in wrong
`);
  expect(cloned(desk, ["Desk.Mail label"])).toContain('  Mail label 2: text "Mail"\n');
});

it("gives another page what it has borrowed of a form, also what is wrong with a field", () => {
  const phone = `Phone: screen, 390 x 844
  Mail: same as Desk.Mail
  Mail fault: same as Desk.Mail fault
`;
  const own = `Phone: screen, 390 x 844
  Mail: field
  Mail fault: text "No address", for Mail, only in wrong
`;
  const app = drawn(FIELDS + phone);
  const orders = [["Desk"], ["Desk.Mail", "Desk.Mail fault"], ["Desk.Mail fault", "Desk.Mail"]];
  for (const names of orders) {
    expect(without(app, names), names.join()).toContain(own);
  }
  // Without its field, a label on the desk is only a text, and nothing can be wrong there any more.
  expect(without(app, ["Desk.Mail"])).toBe(`Desk: screen, 1280 x 800
  Mail label: text "Mail"

${own}`);
});
