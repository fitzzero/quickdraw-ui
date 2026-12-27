// What the editor says about a box, and that everything that one can choose there is really so afterwards, and gone again
// with one undo.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import { entries, equal, type Tree } from "#bones/tree";
import {
  type About,
  aboutBox,
  type By,
  type Flag,
  saysBy,
  type There,
  thereIn,
} from "#board/about";
import { flagged, inRow } from "#board/adjust-how";
import { canStandAt, filled, placed, type Spot } from "#board/adjust-place";
import { sized } from "#board/adjust-size";
import { asExample, onlyIn } from "#board/adjust-state";
import { become } from "#board/become";
import { MEANS, pageOf } from "#board/fixture";
import { type Laid, layPage } from "#board/lay";
import { write } from "#board/write";
import { randomMenu, randomTree } from "../../demo/same/random";

const PAGE = `Page: screen, 390 x 844
  Bar: row
    "Back": link
    "Shop": title, rest
    "Menu": button
  Photo: picture, 160 high
  List: rest
    Card: row, 88 high, many
      Face: picture, 56 wide
      Words: rest
        "Old crown": title
        Gold: text "4,210 gold"
      "Sell": button
    Hint: text "Nothing here yet.", only in empty
  "Buy all": button
  Ask: 120 high, over Page, middle, 300 wide
  More: over Page, below Menu, right
    Settings: link
`;
const about = (laid: Laid, path: string): About => aboutBox(laid, path) as About;
/** The page as one sees it with this box selected. What lies on top is only there then. */
const selecting = (tree: Tree, over: string, screen = over.split(".")[0]): Laid =>
  layPage(tree, screen ?? "", { ...MEANS, over });
/** The page after these changes, which can all be done. */
function after(laid: Laid, changes: readonly Change[], picked?: string): Laid {
  const { tree, wrong, did } = change(laid.tree, changes);
  expect(wrong, JSON.stringify(changes)).toEqual([]);
  // One undo takes all of it back.
  const back = [...did].reverse().flatMap((one) => one.back);
  expect(equal(change(tree, back).tree, laid.tree)).toBe(true);
  const page = tree.boxes.find(({ name }) => name === laid.page.screen) ?? tree.boxes[0];
  return selecting(tree, picked ?? "", page?.name);
}
/** The line of this box, without the room in front of it. */
const lineOf = (laid: Laid, name: string): string =>
  writeText(laid.tree)
    .split("\n")
    .find((line) => line.trim().replaceAll('"', "").startsWith(`${name}:`))
    ?.trim() ?? "";
const says = (laid: Laid, path: string): readonly string[] =>
  about(laid, path).sizes.map(({ now, by }) =>
    `${now} ${saysBy(by, about(laid, path).box.kind)}`.trim(),
  );

it("says how large each box is, and what makes it so large", () => {
  const laid = pageOf(PAGE);
  expect(says(laid, "Page.Photo")).toEqual(["366 fills", "160"]);
  expect(says(laid, "Page.Bar.Shop")[0]).toMatch(/^\d+ takes the rest$/);
  expect(says(laid, "Page.Bar.Menu")).toEqual([
    ...[expect.stringMatching(/^\d+ as its words$/), "44 as its words"],
  ]);
  expect(says(laid, "Page.List")).toEqual(["366 fills", expect.stringMatching(/ takes the rest$/)]);
  expect(says(laid, "Page.List.Card.Words")[1]).toMatch(/ fills$/);
  expect(says(laid, "Page")).toEqual(["390", "844"]);
  const part = pageOf("Orders: service\n  Key: 60 high");
  expect(says(part, "Orders")).toEqual(["200 as its content", "88 as its content"]);
  expect(tryAll(part, "Orders")).toBeGreaterThan(3);
  // What isn't there for a kind has no place in the editor.
  expect(about(laid, "Page.Photo")).toMatchObject({ isSpoken: false, isRow: undefined });
  expect(about(laid, "Page.Bar")).toMatchObject({ isRow: true, stands: ["fill", "start"] });
  expect(about(laid, "Page.Bar.Menu")).toMatchObject({
    isSpoken: true,
    stands: ["start", "middle"],
  });
  expect(about(laid, "Page").stands).toBeUndefined();
  expect(about(laid, "Page.List.Card").states).toEqual(["empty"]);
  expect(about(laid, "Page.List.Card").flags.filter(({ isOn }) => isOn)).toMatchObject([
    { flag: "many", says: "Many", means: "One of many" },
  ]);
  // A list can look another way, and nothing can be in a picture.
  expect(about(laid, "Page.List").looks).toMatchObject({ is: undefined, states: ["empty"] });
  expect(about(laid, "Page.Bar").looks).toEqual({ is: undefined, states: [] });
  expect(about(laid, "Page.Photo").looks).toBeUndefined();
});

it("says a size that somebody types as a hand would that pulls the edge there", () => {
  const laid = pageOf(PAGE);
  const typed = (path: string, way: 0 | 1, to: By | number): string =>
    lineOf(after(laid, sized(laid, path, way, to as number)), path.split(".").at(-1) ?? "");
  expect(typed("Page.Buy all", 0, 121)).toBe(
    'Buy all: button "Buy all", 121 wide'.replace('Buy all: button "Buy all"', '"Buy all": button'),
  );
  // As wide as the page is the same as filling it, also when somebody types more than there is.
  expect(typed("Page.Photo", 0, 900)).toBe("Photo: picture, 160 high");
  expect(typed("Page.Photo", 1, 200)).toBe("Photo: picture, 200 high");
  expect(typed("Page.Buy all", 0, "content")).toBe('"Buy all": button, left');
  expect(typed("Page.List", 1, 300)).toBe("List: 300 high");
  expect(typed("Page.List.Card.Face", 0, "rest")).toBe("Face: picture, rest");
  expect(typed("Page", 0, 820)).toBe("Page: screen, 820 x 844");
});

it("puts a box where one of the nine places is, and lets it fill its room again", () => {
  const laid = pageOf(PAGE);
  const at = (path: string, x: Spot, y: Spot): Laid => after(laid, placed(laid, path, [x, y]));
  expect(lineOf(at("Page.Buy all", "end", "end"), "Buy all")).toBe(
    '"Buy all": button, bottom right',
  );
  expect(lineOf(at("Page.Buy all", "start", "start"), "Buy all")).toBe('"Buy all": button, left');
  // An empty box keeps its size, or there would be nothing left of it.
  expect(lineOf(at("Page.Photo", "middle", "start"), "Photo")).toBe(
    "Photo: picture, 366 x 160, top middle",
  );
  expect(lineOf(at("Page.Bar.Menu", "start", "start"), "Menu")).toBe('"Menu": button, top');
  expect(lineOf(at("Page.Bar.Menu", "start", "middle"), "Menu")).toBe('"Menu": button');
  // Where it stands along the others stays. Only the middle can't, because that one word would mean both ways.
  const fills = (x: Spot, y: Spot): string => {
    const there = at("Page.Buy all", x, y);
    return lineOf(after(there, filled(there, "Page.Buy all")), "Buy all");
  };
  expect(fills("end", "end")).toBe('"Buy all": button, bottom');
  expect(fills("start", "start")).toBe('"Buy all": button');
  expect(fills("start", "middle")).toBe('"Buy all": button');
});

it("lets a list open at its end, and it still scrolls without that", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Log: 300 high
    Line: 200 high, many
    Last: rest`);
  const flagOf = (one: Laid, flag: Flag): boolean | undefined =>
    about(one, "Page.Log").flags.find((is) => is.flag === flag)?.isOn;
  const press = (one: Laid, flag: Flag): Laid => after(one, flagged(one, "Page.Log", flag));
  // As long as it doesn't scroll, nobody has to think about where it opens.
  expect(flagOf(laid, "from the end")).toBeUndefined();
  const scrolling = press(laid, "scrolls");
  expect(flagOf(scrolling, "from the end")).toBe(false);
  const last = press(scrolling, "from the end");
  expect(lineOf(last, "Log")).toBe("Log: 300 high, scrolls from the end");
  expect([flagOf(last, "scrolls"), flagOf(last, "from the end")]).toEqual([true, true]);
  expect(lineOf(press(last, "from the end"), "Log")).toBe("Log: 300 high, scrolls");
  expect(lineOf(press(last, "scrolls"), "Log")).toBe("Log: 300 high");
});

it("turns a row into a column, and nothing in it is gone after that", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Row: row, 200 high
    One: 80 wide
    Two: rest
    "Three": button
    Four: picture`);
  const column = after(laid, inRow(laid, "Page.Row", false));
  const kids = (one: Laid): readonly number[] =>
    ["One", "Two", "Three", "Four"].flatMap((name) =>
      about(one, `Page.Row.${name}`).sizes.map(({ now }) => now),
    );
  expect(Math.min(...kids(column))).toBeGreaterThan(10);
  const row = after(column, inRow(column, "Page.Row", true));
  expect(about(row, "Page.Row").isRow).toBe(true);
  expect(Math.min(...kids(row))).toBeGreaterThan(10);
});

const SPOTS = ["start", "middle", "end"] as const;
/** Whatever somebody could choose for a box is so afterwards. Counts how often that was tried. */
class Tries {
  count = 0;
  private readonly laid: Laid;
  private readonly path: string;
  private readonly now: About;
  constructor(laid: Laid, path: string, now: About) {
    [this.laid, this.path, this.now] = [laid, path, now];
  }
  private does(changes: readonly Change[]): About {
    this.count += 1;
    return about(after(this.laid, changes, this.path), this.path);
  }
  all(): number {
    this.sizes();
    this.places();
    this.ways();
    this.kinds();
    return this.count;
  }
  private sizes(): void {
    const { laid, path, now } = this;
    for (const way of [0, 1] as const) {
      const { by, could, now: pixels } = now.sizes[way];
      for (const to of could.filter((one) => one !== by)) {
        const changes = sized(laid, path, way, to === "number" ? pixels : to);
        const next = this.does(changes).sizes[way];
        // As large as its room, or larger, is the same as filling it, whoever types that.
        const isFull = ["fill", "rest"].includes(next.by) && next.now <= pixels + 1;
        // And what is in the middle, and as large as its room already, stays as it is.
        const isSame = next.by === to || (to === "number" && (isFull || changes.length === 0));
        expect(isSame, `${path}, ${way}: ${by} to ${to}, and it is ${next.by}`).toBe(true);
      }
    }
  }
  private places(): void {
    const { laid, path, now } = this;
    const there = thereIn(laid, path) as There;
    const all = SPOTS.flatMap((x) => SPOTS.map((y) => [x, y] as const));
    for (const spots of now.stands ? all.filter((one) => canStandAt(there, one)) : []) {
      const next = this.does(placed(laid, path, spots)).stands ?? [];
      const isThere = [0, 1].map(
        (way) => now.sizes[way]?.by === "rest" || next[way] === spots[way],
      );
      expect(isThere, `${path} at ${spots.join(" ")}`).toEqual([true, true]);
    }
    if (now.stands) {
      this.does(filled(laid, path));
    }
  }
  private ways(): void {
    const { laid, path, now } = this;
    for (const { flag, isOn } of now.flags.filter(({ isOff }) => !isOff)) {
      const next = this.does(flagged(laid, path, flag)).flags.find((one) => one.flag === flag);
      expect(next?.isOn, `${path} ${flag}`).toBe(!isOn);
    }
    if (now.isRow !== undefined) {
      expect(this.does(inRow(laid, path, !now.isRow)).isRow).toBe(!now.isRow);
    }
    for (const state of now.states ? ["waiting", undefined] : []) {
      // It isn't to be seen then, unless its box shows that state.
      const { tree } = after(laid, onlyIn(laid, path, state));
      expect(entryAt(tree, path)?.box.onlyIn, path).toBe(state);
      this.count += 1;
    }
  }
  private kinds(): void {
    const { laid, path, now } = this;
    for (const { kind } of now.kinds.filter(({ isOn, isOff }) => !isOn && !isOff)) {
      after(laid, become(laid.tree, path, kind));
      this.count += 1;
    }
  }
}
function tryAll(laid: Laid, path: string): number {
  const now = aboutBox(laid, path);
  return now ? new Tries(laid, path, now).all() : 0;
}
it("makes an example of what a box says, and back, and no name is made of that", () => {
  const laid = pageOf(PAGE);
  const words = "Page.List.Card.Words";
  expect(about(laid, `${words}.Old crown`).example).toMatchObject({ isOn: false, isOff: false });
  // Code would have to give the name of each thing under "Old crown".
  const crown = after(laid, asExample(laid, `${words}.Old crown`));
  expect(lineOf(crown, "Title")).toBe('Title: title "Old crown", example');
  expect(about(crown, `${words}.Title`).example).toMatchObject({ isOn: true, isOff: false });
  const cup = after(crown, write(crown.tree, `${words}.Title`, "Silver cup"));
  expect(lineOf(cup, "Title")).toBe('Title: title "Silver cup", example');
  expect(lineOf(after(cup, asExample(cup, `${words}.Title`)), "Silver cup")).toBe(
    '"Silver cup": title',
  );
  // A name that somebody has chosen stays, whatever the words are.
  const gold = after(laid, asExample(laid, `${words}.Gold`));
  expect(lineOf(gold, "Gold")).toBe('Gold: text "4,210 gold", example');
  expect(lineOf(after(gold, asExample(gold, `${words}.Gold`)), "Gold")).toBe(
    'Gold: text "4,210 gold"',
  );
  // Without words there is no example, and it goes with them.
  const none = after(gold, write(gold.tree, `${words}.Gold`, ""));
  expect(lineOf(none, "Gold")).toBe("Gold: text");
  expect(about(none, `${words}.Gold`).example).toMatchObject({ isOn: false, isOff: true });
  expect(asExample(none, `${words}.Gold`)).toEqual([]);
});
it("does whatever one can choose, for each box of a page", () => {
  const { tree } = pageOf(PAGE);
  for (const { path } of entries(tree)) {
    // The hint is only there when the list is empty.
    const count = tryAll(selecting(tree, path), path);
    expect(count > 3, path).toBe(!path.endsWith("Hint"));
  }
});
it("does it on any page", () => {
  let count = 0;
  for (let seed = 1; seed <= 50; seed++) {
    // Some of them have a menu that stands at one of their boxes.
    const tree = (seed % 5 === 0 ? randomMenu : randomTree)(seed);
    for (const { path } of entries(tree)) {
      count += tryAll(selecting(tree, path), path);
    }
  }
  expect(count).toBeGreaterThan(3000);
}, 60_000);
