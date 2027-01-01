// A page can show a part always in one of its states, and then some of its boxes are never there. So where does a menu belong whose
// button is one of them, or a label whose field is? And the same part can be on that page once more, with all of its boxes.
import { expect, it } from "vitest";
import { find } from "#bones/address";
import { needs } from "#bones/needs";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { Dice } from "#board/robot";
import { type Node, pathOf, read } from "#engine/nodes";

interface Seen {
  /** What each menu, hint and label on the page stands at, lies over or is for, when that isn't the page. */
  readonly at: ReadonlyMap<string, readonly string[]>;
  readonly isThere: (path: string) => boolean;
  /** What is left out, with all that is in it. */
  readonly lost: readonly string[];
}
function seenOn(tree: Tree, page: string): Seen {
  const { nodes, lost } = read(tree, find(tree, page).box, needs(tree, page));
  const nameOf = (node: Node): string => pathOf(node).slice(page.length + 1);
  const at = nodes.flatMap((node): readonly (readonly [string, readonly string[]])[] => {
    const { beside, carrier, field } = node;
    const found = [carrier, ...beside.map(({ to }) => to.node), field];
    const those = found.flatMap((one) => (one?.within ? nameOf(one) : []));
    return carrier || field ? [[nameOf(node), those]] : [];
  });
  const all = new Set(nodes.map(nameOf));
  return { at: new Map(at), isThere: (path) => all.has(path), lost: lost.map(nameOf) };
}
function told(text: string, page = "Page"): readonly (readonly [string, readonly string[]])[] {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return [...seenOn(tree, page).at];
}

const SIDE = `Side
  Me: button, only in open
  Ask: button, only in shut
  Mail: field, only in open
`;
const MENU = "Menu: over Page, below Side.Me";
const page = (...lines: readonly string[]): string =>
  ["Page: screen", ...lines].map((line) => `${line}\n`).join("  ");

it("goes to the first copy of a part that has the box, when it stands on the page itself", () => {
  const label = 'Label: text "Mail", for Side.Mail';
  const on = (...copies: readonly string[]): unknown => told(SIDE + page(...copies, MENU, label));
  const both = (name: string): unknown => [
    ["Menu", [`${name}.Me`]],
    ["Label", [`${name}.Mail`]],
  ];
  expect(on("One: same as Side", "Two: same as Side, as shut")).toEqual(both("One"));
  expect(on("One: same as Side, as shut", "Two: same as Side")).toEqual(both("Two"));
  expect(on("One: same as Side, as shut", "Two: same as Side, as shut")).toEqual([]);
  // The button alone will do as well, and so will one beside the box that both of them stand in.
  expect(on("One: same as Side, as shut", "Own: same as Side.Me")).toEqual([["Menu", ["Own"]]]);
  // Also when it stands in a part that shows nothing of it, beside one that lacks the box.
  const hint = `${SIDE}Foot\n  Hint: over Foot, above Side.Me\n`;
  const low = page(
    "Bar",
    "  One: same as Side, as shut",
    "  Low: same as Foot",
    "Two: same as Side",
  );
  expect(told(hint + low)).toEqual([["Bar.Low.Hint", ["Bar.Low", "Two.Me"]]]);
  const inBar = page("Bar", "  One: same as Side, as shut", `  ${MENU}`, "Two: same as Side");
  expect(told(SIDE + inBar)).toEqual([["Bar.Menu", ["Two.Me"]]]);
});
it("never goes over to another copy of the part that it stands in", () => {
  // One shows a piece of a page, one a card that is only there in another state, and one is on a page that is shown itself.
  const foot = `${SIDE}Foot
  Mini: same as Side
  Hint: over Foot, above Side.Me
`;
  const two = page("Two: same as Foot, as shut", "One: same as Foot");
  expect(told(foot + two)).toEqual([["One.Hint", ["One", "One.Mini.Me"]]]);
  const card = `Card
  Mail: field
Side
  Card: same as Card, only in shut
  Foot: text "Foot"
  Label: text "Mail", for Card.Mail
`;
  const cards = page("One: same as Side, as open", "Two: same as Side, as shut");
  expect(told(card.replace('"Foot"\n', '"Foot", only in open\n') + cards)).toEqual([
    ["Two.Label", ["Two.Card.Mail"]],
  ]);
  const home = `Home: screen
  Side
    Me: button, only in open
    Ask: button, only in shut
    Menu: over Home, below Me
  Two: same as Home.Side, as open
`;
  expect(told(home + page("Big: same as Home, as shut"))).toEqual([
    ["Big.Two.Menu", ["Big", "Big.Two.Me"]],
  ]);
});
it("counts a button in the rows of a list as well", () => {
  const list = `List
  Row: many
    Foot
      More: button, only in open
      Late: text "Late", only in shut
  Menu: over List, below Row.Foot.More
    Out: button
  Help: over List, below Row.Foot.Late
`;
  const both = page(
    "One: same as List, as shut",
    "Two: same as List",
    "Menu: over Page, below List.Row.Foot.More",
  );
  expect(told(list + both)).toEqual([
    ["One.Help", ["One", "One.Row"]],
    ["Two.Menu", ["Two", "Two.Row"]],
    ["Two.Help", ["Two", "Two.Row"]],
    ["Menu", ["Two.Row"]],
  ]);
  const { tree } = readText(list + page("One: same as List, as shut"));
  expect(seenOn(tree, "Page").lost).toEqual(["One.Menu", "One.Menu.Out"]);
});
it("stays when something else can do, or when only it shows that part itself", () => {
  const own = `${SIDE}  Logo: picture
  First: over Side, below Me, above Logo
  Both: over Side, below Me, right of Logo
  Deep: over Side, in front of Me
  Box: 40 high, only in open
  Note: text "New", over Side.Box, middle
`;
  // Of two places in the same direction, the second one only counts without the first. And depth is no place. But nothing lies over a
  // box that isn't there.
  expect(told(own + page("One: same as Side, as shut"))).toEqual([
    ["One.First", ["One", "One.Logo"]],
    ["One.Deep", ["One"]],
  ]);
  const itself = page(MENU, "  Mini: same as Side, as shut");
  expect(told(SIDE + itself)).toEqual([["Menu", []]]);
  const deeper = page("Menu: over Page, below Side.Sub.Out", "  Mini: same as Side, as shut");
  const sub = `${SIDE}  Sub: over Side, below Me\n    Out: button\n`;
  expect(told(sub + deeper)).toEqual([["Menu", []]]);
  // And so do all rows that lie on top, each with such a part in it.
  const { tree } = readText(
    SIDE + page("Note: many, over Page, below Side.Me", "  Mini: same as Side, as shut"),
  );
  const [note] = needs(tree, "Page").inside;
  const rows = read(tree, find(tree, "Page.Note").box, note);
  expect(rows.nodes.map(({ box }) => box.name)).toEqual(["Note", "Mini", "Ask"]);
});

// --- any drawing

/** A part with a card in it, one that shows a piece of that, and pages with a few of them. Each has menus, hints and labels. */
function anyText(dice: Dice): string {
  const maybe = (often: number, says: string): string => (dice.next() < often ? says : "");
  const state = (): string => dice.pick(["open", "shut", "late"]);
  const some = (most: number, one: () => readonly string[]): readonly string[] =>
    Array.from({ length: 1 + dice.below(most) }, one).flat();
  let count = 0;
  const [boxes, fields]: [string[], string[]] = [[], []];
  const inside = (around: string, deep: number, hasCard: boolean): readonly string[] =>
    some(3, () => {
      const [name, thrown] = [`B${++count}`, dice.next()];
      const path = `${around}.${name}`;
      const only = maybe(0.5, `, only in ${state()}`);
      boxes.push(path);
      if (deep > 0 && thrown < 0.35) {
        const kids = inside(path, deep - 1, hasCard).map((line) => `  ${line}`);
        return [`${name}: 40 high${only}`, ...kids];
      }
      if (hasCard && thrown < 0.55) {
        return [`${name}: same as Card${maybe(0.4, `, as ${state()}`)}${only}`];
      }
      if (thrown < 0.7) {
        fields.push(path);
      }
      return [`${name}: ${thrown < 0.7 ? "field" : "button"}${only}`];
    });
  const tops = (over: string): readonly string[] =>
    some(3, () => {
      const field = dice.next() < 0.25 && fields.length > 0 && dice.pick(fields);
      const along = `, ${dice.pick(["below", "above"])} ${dice.pick(boxes)}`;
      const across = maybe(0.3, `, ${dice.pick(["left of", "right of"])} ${dice.pick(boxes)}`);
      return [
        `T${++count}: text "Hi", ${field ? `for ${field}` : `over ${over}${along}${across}`}`,
      ];
    });
  const copies = (): readonly string[] =>
    some(3, () => {
      const part = dice.pick(["Side", "Side", "Card", "Foot", dice.pick(boxes)]);
      return [`C${++count}: same as ${part}${maybe(0.6, `, as ${state()}`)}`];
    });
  const card = inside("Card", 1, false);
  const side = inside("Side", 2, true);
  const foot = [`Mini: same as ${dice.pick(["Side", "Card", ...boxes])}`, ...tops("Foot")];
  const parts = { Card: card, Side: [...side, ...tops("Side")], Foot: foot };
  const group = ["Bar", ...[...copies(), ...tops("Page")].map((line) => `  ${line}`)];
  const pages = {
    "Page: screen": [...(dice.next() < 0.4 ? group : []), ...copies(), ...tops("Page")],
    "Wall: screen": [`Big: same as Page${maybe(0.5, `, as ${state()}`)}`],
  };
  return Object.entries({ ...parts, ...pages })
    .flatMap(([name, lines]) => [name, ...lines.map((line) => `  ${line}`)])
    .join("\n");
}
it("has each of them where it is without any state, as long as one sees that box, in any drawing", () => {
  let [stays, goes, lost] = [0, 0, 0];
  for (let seed = 1; seed <= 500; seed++) {
    const text = anyText(new Dice(seed));
    const [usual, set] = [text.replaceAll(/, as \w+/g, ""), text].map((one) => readText(one).tree);
    for (const name of ["Page", "Wall"]) {
      const [before, now] = [usual, set].map((tree) => seenOn(tree as Tree, name)) as [Seen, Seen];
      for (const [path, those] of before.at) {
        const what = `${seed}: ${path} on ${name}`;
        const there = those.filter(now.isThere);
        if (now.lost.includes(path)) {
          // It needs one that isn't there, or it stands in one that does.
          const isIn = now.lost.some((one) => path.startsWith(`${one}.`));
          expect(isIn || there.length < those.length, what).toBe(true);
          lost += 1;
        } else if (now.isThere(path)) {
          const found = now.at.get(path) ?? [];
          expect(found, what).toEqual(expect.arrayContaining([...there]));
          expect(found.every(now.isThere), what).toBe(true);
          stays += there.length === those.length ? 1 : 0;
          goes += found.length > there.length ? 1 : 0;
        }
      }
    }
  }
  expect([stays > 2000, goes > 50, lost > 100]).toEqual([true, true, true]);
});
it("ends somewhere, also when what is never there would be more than any computer has room for", () => {
  // Each part shows the next one ten times.
  const parts = Array.from({ length: 9 }, (_, k) => {
    const next = k < 8 ? `same as Part${k + 1}` : "picture";
    const lines = Array.from({ length: 10 }, (_one, n) => `  B${n}: ${next}\n`);
    return `Part${k}\n${lines.join("")}`;
  });
  const side = "Side\n  All: same as Part0, only in open\n  Late: text, only in shut\n";
  const { tree } = readText(page("One: same as Side, as shut") + side + parts.join(""));
  const { nodes } = read(tree, find(tree, "Page").box, undefined);
  expect(nodes.map(({ box }) => box.name)).toEqual(["Page", "One", "Late"]);
});
it("takes no longer for that than without any state, however much somebody draws", () => {
  const lines = (count: number, line: (k: number) => string): string =>
    Array.from({ length: count }, (_, k) => `${line(k)}\n`).join("");
  const face = "Card\n  Face: picture, only in open\n  Late: text, only in shut\n";
  // Hints at what comes last in a part, after much that shows something else. And a thousand parts, each in the one before.
  const wide = `Part0
${lines(1300, (k) => `  T${k}: same as Tiny`)}${lines(1300, (k) => `  H${k}: text "Hi", over Part0, below Card.Face`)}  Card: same as Card
Tiny
  Face: picture
`;
  const deep = lines(1000, (k) => {
    const next = k < 999 ? `Part${k + 1}` : "Card";
    return `Part${k}\n  In: same as ${next}\n  Hint: text "Hi", over Part${k}, below Card.Face`;
  });
  for (const parts of [wide, deep]) {
    const { tree, wrong } = readText(`${page("One: same as Part0, as shut")}${parts}${face}`);
    expect(wrong).toEqual([]);
    const from = performance.now();
    expect(read(tree, find(tree, "Page").box, undefined).lost.length).toBeGreaterThan(900);
    // It's a tenth of a second. When each of them looks for its box again, it's ten times as much and more.
    expect(performance.now() - from).toBeLessThan(700);
  }
});
