// What the editor says about a box, and that everything that one can choose there is really so afterwards, and gone again
// with one undo.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { entriesIn, entryAt } from "#bones/address";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import { type Box, entries, equal, type Lines, mostOf, statesOf, type Tree } from "#bones/tree";
import {
  type About,
  aboutBox,
  type By,
  type Flag,
  saysBy,
  type There,
  thereIn,
} from "#board/about";
import { flagged, inOrder, lined } from "#board/adjust-how";
import { canStandAt, filled, placed, type Spot } from "#board/adjust-place";
import { sized } from "#board/adjust-size";
import { asExample, onlyIn, shownAs } from "#board/adjust-state";
import { become } from "#board/become";
import { partWithStates } from "#board/drawings";
import { MEANS, pageOf } from "#board/fixture";
import { type Laid, layPage, numberOf } from "#board/lay";
import { Dice } from "#board/robot";
import { write } from "#board/write";
import { randomMenu, randomTable, randomTree } from "../../demo/same/random";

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
  // A slider shows no words, and nothing stands in it either.
  const sound = pageOf("Sound: screen, 390 x 844\n  Row: row\n    Loud: slider");
  expect(says(sound, "Sound.Row.Loud")).toEqual(["120 as its look", "44 as its look"]);
  expect(tryAll(part, "Orders")).toBeGreaterThan(3);
  // What isn't there for a kind has no place in the editor.
  expect(about(laid, "Page.Photo")).toMatchObject({ isSpoken: false, order: undefined });
  expect(about(laid, "Page.Bar")).toMatchObject({ order: "row", stands: ["fill", "start"] });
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
  const column = after(laid, inOrder(laid, "Page.Row", "column"));
  const kids = (one: Laid): readonly number[] =>
    ["One", "Two", "Three", "Four"].flatMap((name) =>
      about(one, `Page.Row.${name}`).sizes.map(({ now }) => now),
    );
  expect(Math.min(...kids(column))).toBeGreaterThan(10);
  const row = after(column, inOrder(column, "Page.Row", "row"));
  expect(about(row, "Page.Row").order).toBe("row");
  expect(Math.min(...kids(row))).toBeGreaterThan(10);
});

const FIELDS = `Page: screen, 390 x 844
  Name: field "Your name"
  About: field "A few words about you", 6 lines
  Note: field "For later", 200 high
  Bar: row
    Message: field "Write a message", rest, up to 5 lines
    "Send": button, bottom
  Again: same as Page.About
  Long: field "Everything", rest
`;
it("says how many lines a field has, and what makes it so high", () => {
  const laid = pageOf(FIELDS);
  const lines = (path: string): unknown => about(laid, path).lines;
  expect(lines("Page.Name")).toEqual({ count: 1, grows: false });
  expect(lines("Page.About")).toEqual({ count: 6, grows: false });
  expect(lines("Page.Bar.Message")).toEqual({ count: 5, grows: true });
  // When something else says how high it is, that's as many as fit.
  expect(lines("Page.Note")).toEqual({ count: 8, grows: false });
  expect(lines("Page.Long")).toEqual({ count: 6, grows: false });
  // A button has an optional line cap ("at most"), while whatever repeats a field has none.
  expect(lines("Page.Bar.Send")).toEqual({ count: undefined, grows: true, isMost: true });
  expect(lines("Page.Again")).toBeUndefined();
  expect(says(laid, "Page.Name")[1]).toBe("44 as its words");
  expect(says(laid, "Page.About")[1]).toBe("154 as its lines");
  // It's as high as when the page opens.
  expect(says(laid, "Page.Bar.Message")[1]).toBe("44 as its lines");
  expect(says(laid, "Page.Note")[1]).toBe("200");
  expect(says(laid, "Page.Again")[1]).toBe("154 as its lines");
  // Only the part itself can say that it has none.
  expect(about(laid, "Page.About").sizes[1].could).toContain("content");
  expect(about(laid, "Page.Again").sizes[1].could).toEqual(["number", "lines", "rest"]);
});

it("gives a field as many lines as somebody wants, and nothing else says how high it is then", () => {
  const laid = pageOf(FIELDS);
  const with_ = (path: string, lines: Lines, from = laid): string =>
    lineOf(after(from, lined(from, path, lines)), path.split(".").at(-1) ?? "");
  expect(with_("Page.Name", 3)).toBe('Name: field "Your name", 3 lines');
  expect(with_("Page.Name", { upTo: 5 })).toBe('Name: field "Your name", up to 5 lines');
  expect(with_("Page.About", { upTo: 6 })).toBe(
    'About: field "A few words about you", up to 6 lines',
  );
  expect(with_("Page.Note", 3)).toBe('Note: field "For later", 3 lines');
  expect(with_("Page.Long", 4)).toBe('Long: field "Everything", 4 lines');
  // One line is what most fields have. So nothing says that, whatever has made it higher.
  expect(with_("Page.About", 1)).toBe('About: field "A few words about you"');
  expect(with_("Page.Note", 1)).toBe('Note: field "For later"');
  expect(with_("Page.Long", 1)).toBe('Long: field "Everything"');
  // In a row, it still takes the rest of the width.
  expect(with_("Page.Bar.Message", 1)).toBe('Message: field "Write a message", rest');
  expect(with_("Page.Bar.Message", 3)).toBe('Message: field "Write a message", 3 lines, rest');
  // A button, title, text or link sets a line cap and normalizes to 1 line / up to N lines.
  expect(with_("Page.Bar.Send", 1)).toBe('"Send": button, 1 line, bottom');
  expect(with_("Page.Bar.Send", 3)).toBe('"Send": button, up to 3 lines, bottom');
  const capped = after(laid, lined(laid, "Page.Bar.Send", 3));
  expect(lineOf(after(capped, lined(capped, "Page.Bar.Send", undefined)), "Send")).toBe(
    '"Send": button, bottom',
  );
  // It's like that already, or nobody can set lines there.
  for (const [path, lines] of [
    ["Page.Name", 1],
    ["Page.About", 6],
    ["Page.Bar.Message", { upTo: 5 }],
    ["Page.Bar.Send", undefined],
    ["Page.Again", 3],
  ] as const) {
    expect(lined(laid, path, lines), path).toEqual([]);
  }
  // Another size takes the place of its lines.
  const typed = (to: By | number): string =>
    lineOf(after(laid, sized(laid, "Page.About", 1, to as number)), "About");
  expect(typed(100)).toBe('About: field "A few words about you", 100 high');
  expect(typed("content")).toBe('About: field "A few words about you"');
  expect(typed("lines")).toBe(lineOf(laid, "About"));
  // Below each other, a field with lines still has them. Its width was only a word for the row.
  const column = after(laid, inOrder(laid, "Page.Bar", "column"));
  expect(lineOf(column, "Message")).toBe('Message: field "Write a message", up to 5 lines');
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
    this.lines();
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
        const isKept = isFull || changes.length === 0;
        // In a table, one that only goes by its column has no width itself. What its column says is another thing.
        const isBack =
          to === "column" && entryAt(after(laid, changes).tree, path)?.box.wide === undefined;
        const isSame = next.by === to || isBack || (to === "number" && isKept);
        expect(isSame, `${path}, ${way}: ${by} to ${to}, and it is ${next.by}`).toBe(true);
      }
    }
  }
  private lines(): void {
    const { laid, path, now } = this;
    if (!now.lines) {
      return;
    }
    const tries: readonly (Lines | undefined)[] = now.lines.isMost
      ? [1, 3, { upTo: 4 }, undefined]
      : [1, 3, { upTo: 4 }];
    for (const lines of tries) {
      const next = this.does(lined(laid, path, lines)).lines;
      const said = now.lines.isMost
        ? { count: lines === undefined ? undefined : mostOf(lines), grows: true, isMost: true }
        : { count: mostOf(lines as Lines), grows: typeof lines !== "number" };
      expect(next, `${path} with ${JSON.stringify(lines)}`).toEqual(said);
    }
  }
  private places(): void {
    const { laid, path, now } = this;
    const there = thereIn(laid, path) as There;
    const all = SPOTS.flatMap((x) => SPOTS.map((y) => [x, y] as const));
    for (const spots of now.stands ? all.filter((one) => canStandAt(there, one)) : []) {
      const next = this.does(placed(laid, path, spots)).stands ?? [];
      const isThere = [0, 1].map(
        // What can only fill its room has no other place in there, such as a row in its table.
        (way) =>
          now.sizes[way]?.by === "rest" ||
          now.sizes[way]?.could.length === 1 ||
          next[way] === spots[way],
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
      const changes = flagged(laid, path, flag);
      if (flag === "many" && now.box.onlyIn) {
        // The box around it can show another state then, so this one isn't to be seen. The drawing still says it.
        expect(entryAt(after(laid, changes).tree, path)?.box.many, path).toBe(
          isOn ? undefined : true,
        );
        continue;
      }
      const next = this.does(changes).flags.find((one) => one.flag === flag);
      expect(next?.isOn, `${path} ${flag}`).toBe(!isOn);
    }
    for (const order of now.orders) {
      expect(this.does(inOrder(laid, path, order)).order, `${path} as a ${order}`).toBe(order);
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
const PARTS = `Page: screen, 900 x 600, row
  Side: same as Side
  Bar: same as Bar
  Main: rest
Side: 240 wide
  Chats: rest
    Chat: link, many, only in filled
    Gray: 20 high, many, only in loading
    None: text, only in empty
  You
    Me: button, only in signed in
    Sign in: button, only in signed out
    Wait: text "One moment", only in loading
    Still: text "Still here", only in loading, only in slow
Bar: 40 high
`;
const areOn = (laid: Laid): readonly string[] =>
  (about(laid, "Page.Side").shows ?? []).flatMap((one) => (one.isOn ? [one.state] : []));
it("says in which states one always sees a part, and takes another one", () => {
  const laid = pageOf(PARTS);
  const states = ["filled", "loading", "empty", "signed in", "signed out", "slow"];
  expect(about(laid, "Page.Side").shows?.map(({ state }) => state)).toEqual(states);
  expect(areOn(laid)).toEqual([]);
  // A part without states has nothing to choose, and neither has any other box.
  expect([about(laid, "Page.Bar").shows, about(laid, "Page.Main").shows]).toEqual([
    undefined,
    undefined,
  ]);
  let now = laid;
  for (const [press, line] of [
    ["signed out", "Side: same as Side, as signed out"],
    // That one is about the chats, so both of them hold.
    ["empty", "Side: same as Side, as signed out, as empty"],
    // And that one is about both, so it takes the place of both.
    ["loading", "Side: same as Side, as loading"],
    ["slow", "Side: same as Side, as loading, as slow"],
    ["slow", "Side: same as Side, as loading"],
    ["signed in", "Side: same as Side, as signed in"],
    ["signed in", "Side: same as Side"],
    ["filled", "Side: same as Side, as filled"],
    ["", "Side: same as Side"],
  ] as const) {
    now = after(now, shownAs(now, "Page.Side", press));
    expect(lineOf(now, "Side")).toBe(line);
  }
  expect(shownAs(now, "Page.Side", "")).toEqual([]);
  expect(shownAs(now, "Page.Main", "empty")).toEqual([]);
});
it("says of a state that needs another one that both hold, and takes them away like that", () => {
  const laid = pageOf(PARTS.replace("same as Side\n", "same as Side, as slow\n"));
  expect(areOn(laid)).toEqual(["loading", "slow"]);
  const pressed = (state: string): string =>
    lineOf(after(laid, shownAs(laid, "Page.Side", state)), "Side");
  // One still sees that it's loading, as one did before.
  expect(pressed("slow")).toBe("Side: same as Side, as loading");
  // And without that, nothing says that it's slow.
  expect(pressed("loading")).toBe("Side: same as Side");
  expect(pressed("signed out")).toBe("Side: same as Side, as signed out");
  expect(pressed("empty")).toBe("Side: same as Side, as slow, as empty");
});
it("takes what a state needs beside it, and only one of the things that it can be there with", () => {
  const list = `List: 240 wide
  Row: link, many, only in filled
  Old: text "From yesterday", only in filled, only in offline
  None: text "Nothing here", only in empty
  Off: text "No connection", only in empty, only in offline
`;
  const page = (as: string): Laid =>
    pageOf(`Page: screen, 390 x 844\n  Side: same as List${as}\n${list}`);
  const pressed = (as: string, state: string): string =>
    lineOf(after(page(as), shownAs(page(as), "Page.Side", state)), "Side");
  // So one sees no list with something in it that is empty as well.
  expect(pressed("", "offline")).toBe("Side: same as List, as filled, as offline");
  expect(pressed(", as empty", "offline")).toBe("Side: same as List, as empty, as offline");
  expect(pressed(", as filled, as offline", "empty")).toBe(
    "Side: same as List, as offline, as empty",
  );
  // What it needs takes the place of something else as well: nobody is signed in while it's loading.
  const side = pageOf(`Page: screen, 390 x 844
  Side: same as Side, as signed in
Side: 240 wide
  Chats: rest
    Still: text "Still here", only in loading, only in slow
  Me: button, only in signed in
  Wait: text "One moment", only in loading
`);
  expect(lineOf(after(side, shownAs(side, "Page.Side", "slow")), "Side")).toBe(
    "Side: same as Side, as loading, as slow",
  );
  // Whoever writes only "offline" gets both, and can take one of them away.
  expect(areOn(page(", as offline"))).toEqual(["filled", "offline", "empty"]);
  expect(pressed(", as offline", "empty")).toBe("Side: same as List, as offline, as filled");
});
it("says with each of them what one sees there, whatever somebody presses", () => {
  let count = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const dice = new Dice(seed);
    const page: Box = { name: "Page", kind: "screen", inside: [{ name: "Side", same: "Side" }] };
    let laid = layPage({ boxes: [page, partWithStates(dice, "Side")], arrows: [] }, "Page", MEANS);
    for (let k = 0; k < 6 && about(laid, "Page.Side").shows; k++) {
      const { state, isOn } = dice.pick(about(laid, "Page.Side").shows ?? []);
      const before = areOn(laid);
      laid = after(laid, shownAs(laid, "Page.Side", state));
      const now = areOn(laid);
      expect(now.includes(state)).toBe(!isOn);
      // Each list has states of its own, and only this one is another now.
      const others = (all: readonly string[]): readonly string[] =>
        all.filter((one) => one.slice(-1) !== state.slice(-1));
      expect(others(now)).toEqual(others(before));
      const { tree, page: cells, part } = laid;
      const isThere = (path: string): boolean =>
        part.isThere[numberOf(cells, `Page.${path}`)] === true;
      for (const { path, box, parent } of entriesIn(tree, "Side").slice(1)) {
        const known = (parent?.box.inside ?? []).flatMap(statesOf);
        if (parent && isThere(parent.path) && known.some((one) => now.includes(one))) {
          const isMeant = statesOf(box).every((one) => now.includes(one));
          expect(isThere(path), `${seed} ${path}`).toBe(isMeant);
          count += 1;
        }
      }
    }
  }
  expect(count).toBeGreaterThan(1000);
});
it("says no state that holds only in a part in there that always shows its own", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Side: same as Side, as slow
Side: 240 wide
  Chats: same as List, as filled
  Wait: text "One moment", only in slow
List: 200 x 100
  Chat: text, only in filled
  Still: text "Still here", only in loading, only in slow
`);
  // For that line, "slow" would need "loading". But this list is always filled, and listens to nobody.
  expect(about(laid, "Page.Side").shows).toEqual([{ state: "slow", isOn: true, isLost: false }]);
});
it("leaves it to the part what one looks at there, and says of a field at each place what is wrong", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Side: same as Side
  Mail: same as Mail
  Bad: text "That's no address", for Mail, only in wrong
Side: 240 wide
  Me: button, only in signed in
  Sign in: button, only in signed out
Mail: field
`);
  // A press on one of them there would change nothing on this page.
  expect(about(laid, "Page.Side").looks).toBeUndefined();
  expect(about(laid, "Page.Side").shows?.map(({ state }) => state)).toEqual([
    "signed in",
    "signed out",
  ]);
  expect(about(laid, "Page.Mail").looks).toMatchObject({ is: undefined, states: ["wrong"] });
});
it("goes on saying a state that nobody draws any more, so that one can take it away", () => {
  const { tree } = pageOf(PARTS.replace("same as Side\n", "same as Side, as signed out\n"));
  const { tree: next } = change(tree, [{ do: "remove", box: "Side.You.Sign in" }]);
  const laid = layPage(next, "Page", MEANS);
  const lost = about(laid, "Page.Side").shows?.at(-1);
  expect(lost).toEqual({ state: "signed out", isOn: true, isLost: true });
  expect(lineOf(after(laid, shownAs(laid, "Page.Side", "signed out")), "Side")).toBe(
    "Side: same as Side",
  );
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
it("does it in any table", () => {
  let count = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const tree = randomTable(seed);
    for (const { path } of entries(tree)) {
      count += tryAll(selecting(tree, path), path);
    }
  }
  expect(count).toBeGreaterThan(3000);
}, 60_000);

it("offers Wraps on rows and open row choices, preserves wide + rest, and cleans up when turned off or switched", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Deck: row, wraps, scrolls
    Card: 160 wide, rest, 80 high
  Tags: choice "Wood", "Sail", row
  Plain: 100 high
`);
  expect(about(laid, "Page.Deck").flags.map(({ flag }) => flag)).toContain("wraps");
  expect(about(laid, "Page.Tags").flags.map(({ flag }) => flag)).toContain("wraps");
  expect(about(laid, "Page.Plain").flags.map(({ flag }) => flag)).not.toContain("wraps");

  // Typing a new width on a `wide, rest` card in `row, wraps` preserves `rest`.
  const resized = after(laid, sized(laid, "Page.Deck.Card", 0, 200));
  expect(lineOf(resized, "Card")).toBe("Card: 200 x 80, rest");

  // Turning Wraps off on a scrolling row drops `rest` cleanly in one undoable stroke.
  const unwrapped = after(resized, flagged(resized, "Page.Deck", "wraps"));
  expect(lineOf(unwrapped, "Deck")).toBe("Deck: row, scrolls");
  expect(lineOf(unwrapped, "Card")).not.toContain("rest");

  // Turning Wraps off on a non-scrolling row keeps `rest` and strips `wide`.
  const dry = pageOf(`Page: screen, 390 x 844
  Deck: row, wraps
    Card: 160 wide, rest, 80 high
`);
  const dryOff = after(dry, flagged(dry, "Page.Deck", "wraps"));
  expect(lineOf(dryOff, "Card")).toBe("Card: 80 high, rest");

  // Switching `row, wraps, scrolls` to a column strips `wraps` and drops incompatible `rest`.
  const asCol = after(laid, inOrder(laid, "Page.Deck", "column"));
  expect(lineOf(asCol, "Deck")).toBe("Deck: scrolls");
});
