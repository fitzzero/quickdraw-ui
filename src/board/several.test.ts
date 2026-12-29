// Several pages and sentences at once, on random boards. Whatever a hand does with them, no page lies on another one, and one
// step back brings everything back as it was.
import { expect, it, vi } from "vitest";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { readText } from "#bones/text";
import { entries, equal, type Tree } from "#bones/tree";
import { isWords, wordsCalled } from "#board/at-once";
import { clipAll } from "#board/clip-all";
import { Copy } from "#board/copy";
import { oddTree, withSame } from "#board/drawings";
import { inRow } from "#board/in-row";
import { tellBoard } from "#board/lines";
import { PagePull } from "#board/page-pull";
import { pasted } from "#board/paste";
import { end, type Point, spanOf } from "#board/rect";
import { Dice, tidyPage } from "#board/robot";
import { Room } from "#board/room";
import { type Lies, rowsOf, type Size, wordsSize } from "#board/rows";
import { copyAll, goneAll, type Lying, placed, takes } from "#board/several";
import { freeNearFor, isFree } from "#board/view";
import type { Beside } from "#board/wire";

vi.setConfig({ testTimeout: 60_000 });

const sizeOf = (page: string, tree: Tree): Size => {
  const { wide = 390, high = 844 } = entryAt(tree, page)?.box ?? {};
  return { wide, high };
};
/** A board on a server, and somebody at it. */
class Board {
  readonly copy: Copy;
  private readonly room: Room;
  private count = 0;
  /** So many strokes there were. */
  strokes = 0;

  constructor(tree: Tree, beside: Beside) {
    this.room = new Room({ n: 0, text: "", beside: {} }, () => 0);
    this.copy = new Copy("a", this.room.start());
    this.does(
      tree.boxes.map((box) => ({ do: "add", box: { ...box, inside: [] } })),
      beside,
    );
    this.does(change(this.copy.shown, addsFor(tree)).did.map(({ done }) => done));
  }
  get lies(): Lies {
    const { shown: tree, places, notes } = this.copy;
    return { tree, places, notes, sizeOf };
  }
  /** Where each page and each sentence is. All of them have a place here. */
  get lying(): readonly Lying[] {
    const { shown, places, notes } = this.copy;
    return [
      ...shown.boxes.map(({ name }): Lying => {
        const [x, y] = places.get(name) ?? [NaN, NaN];
        return { name, x, y, ...sizeOf(name, shown) };
      }),
      ...[...notes.values()].map(({ id, says, at: [x, y] = [NaN, NaN] }): Lying => {
        return { name: wordsCalled(id), x, y, ...wordsSize(says), isWords: true };
      }),
    ];
  }
  readonly newId = (): string => `n${(this.count += 1)}`;
  /** All of it can be done, and the server does the same. */
  does(...[changes, beside, whole]: Parameters<Board["make"]>): void {
    expect(this.make(changes, beside, whole)).toEqual([]);
    this.strokes += 1;
  }
  private make(
    changes: Parameters<Copy["make"]>[0],
    beside?: Beside,
    whole?: true,
  ): readonly unknown[] {
    const { wrong } = this.copy.make(changes, beside, whole && { whole });
    return [...wrong, ...this.send()];
  }
  back(): void {
    this.copy.undo();
    expect(this.send()).toEqual([]);
  }
  private send(): readonly unknown[] {
    const { copy, room } = this;
    const all: unknown[] = [];
    for (let sent = copy.next(); sent; sent = copy.next()) {
      const { stroke, wrong } = room.take(sent, { id: "a", name: "Ada" });
      if (stroke) {
        copy.hear(stroke);
      }
      copy.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
      all.push(...wrong);
    }
    expect(equal(room.tree, copy.shown)).toBe(true);
    expect(room.places).toEqual(copy.places);
    return all;
  }
}
const addsFor = (tree: Tree): Parameters<Copy["make"]>[0] => [
  ...tree.boxes.flatMap(({ name, inside = [] }) =>
    inside.map((box) => ({ do: "add", into: name, box }) as const),
  ),
  ...tree.arrows.map((arrow) => ({ do: "connect", arrow }) as const),
];

const NAMES = ["Home", "Home phone", "Shop", "Cart", "Cart phone", "Me"];
const SAYS = ["1 Buy", "Everyone starts here", "Nobody has thought about this one yet"];
/** Two to six pages and up to three sentences, all over the place. Some pages repeat parts of others, or lead there. */
function boardFor(dice: Dice): Board {
  const pages = NAMES.slice(0, 2 + dice.below(5)).map((name) => {
    return { ...tidyPage(dice.below(1e6)), name };
  });
  let tree: Tree = { boxes: pages, arrows: [] };
  const any = (): string => dice.pick(entries(tree)).path;
  for (let k = 0; k < 4; k++) {
    const box = { name: `Same ${k}`, same: any() };
    const arrow = { from: any(), to: any(), does: dice.pick(["", "opens", "goes back there"]) };
    // What can't be isn't there.
    tree = change(tree, [
      { do: "add", into: dice.pick(pages).name, box },
      { do: "connect", arrow },
    ]).tree;
  }
  const all: Lying[] = [];
  const add = (one: Lying): void => {
    const [at = one] = freeNearFor([one], all.map(takes));
    all.push({ ...at, x: Math.round(at.x), y: Math.round(at.y) });
  };
  const spot = (): { x: number; y: number } => ({
    ...{ x: Math.round(dice.from(-2000, 2000)), y: Math.round(dice.from(-2000, 2000)) },
  });
  pages.forEach(({ name }) => add({ name, ...spot(), ...sizeOf(name, tree) }));
  SAYS.slice(0, dice.below(4)).forEach((says, k) => {
    add({ name: wordsCalled(`s${k}`), ...spot(), ...wordsSize(says), isWords: true });
  });
  const at = new Map(all.map(({ name, x, y }) => [name, [x, y] as const]));
  return new Board(tree, {
    places: Object.fromEntries(pages.map(({ name }) => [name, at.get(name) ?? [0, 0]])),
    notes: SAYS.flatMap((says, k) => {
      const place = at.get(wordsCalled(`s${k}`));
      return place ? [{ id: `s${k}`, says, at: place }] : [];
    }),
  });
}
/** No page lies on another one or on a sentence, or is too near. */
function expectApart(all: readonly Lying[], what: string): void {
  for (const one of all) {
    const others = all.filter((other) => other !== one).map(takes);
    expect(isFree(one, others), `${what}: ${one.name}`).toBe(true);
  }
}
const pointOf = (all: readonly Lying[], name: string): Point => {
  const { x, y } = all.find((one) => one.name === name) ?? { x: NaN, y: NaN };
  return [x, y];
};
/** Where each of them lies from the first one on. */
function spread(all: readonly Lying[], names: readonly string[]): readonly Point[] {
  const [first = [0, 0]] = names.map((name) => pointOf(all, name));
  return names.map((name) => {
    const [x, y] = pointOf(all, name);
    return [x - first[0], y - first[1]];
  });
}
const seen = ({ copy }: Board): Pick<Copy, "shown" | "places" | "notes"> => ({
  ...{ shown: copy.shown, places: new Map(copy.places), notes: new Map(copy.notes) },
});
/** Making a board takes longer than whatever a hand does on it. So one that is as it was again is there for the next test. */
const boards = new Map<number, Board>();
/** Does something with some of them, on 1,000 boards. After that nothing lies on anything, and one step back all is as it was. */
function each(
  what: string,
  doIt: (board: Board, names: readonly string[], dice: Dice) => void,
): void {
  for (let seed = 1; seed <= 1000; seed++) {
    const board = boards.get(seed) ?? boardFor(new Dice(seed));
    boards.delete(seed);
    const dice = new Dice(seed + 1e6);
    const all = dice.shuffle(board.lying.map(({ name }) => name));
    const names = all.slice(0, 2 + dice.below(all.length - 1));
    const [before, { strokes }] = [seen(board), board];
    doIt(board, names, dice);
    expectApart(board.lying, `${what} on board ${seed}`);
    if (board.strokes > strokes) {
      board.back();
    }
    const now = seen(board);
    // An arrow that comes back is the last one then.
    expect(equal(now.shown, before.shown), `${what} on board ${seed}, and taken back`).toBe(true);
    expect([now.places, now.notes]).toEqual([before.places, before.notes]);
    boards.set(seed, board);
  }
}

it("carries several, and they keep how they lie to each other", () => {
  each("carried", (board, names, dice) => {
    const own = board.lying.filter(({ name }) => names.includes(name));
    const pages = own.filter((one) => !one.isWords);
    const whole = spanOf(pages.length > 0 ? pages : own);
    const parts = own.map((one) => ({ ...one, x: one.x - whole.x, y: one.y - whole.y }));
    const others = board.lying.filter(({ name }) => !names.includes(name));
    const around = {
      ...{ pages: others.filter((one) => !one.isWords), taken: others.map(takes), parts },
      view: { x: 0, y: 0, zoom: dice.from(0.1, 1) },
      ...{ pane: { wide: 1200, high: 800, top: 60, bottom: 60, side: 20 }, reach: 8 },
    };
    const pull = new PagePull();
    pull.put(whole, around, "moved");
    const raw = { ...whole, x: dice.from(-3000, 3000), y: dice.from(-3000, 3000) };
    const { rect } = pull.put(raw, around, "moved");
    const at = parts.map((one) => ({ ...one, x: rect.x + one.x, y: rect.y + one.y }));
    const before = spread(board.lying, names);
    board.does([], placed(board.copy.notes, at));
    expect(spread(board.lying, names)).toEqual(before);
  });
});

it("puts several in a row, in the order in which they lay from left to right", () => {
  let count = 0;
  each("in a row", (board, names) => {
    const own = board.lying.filter(({ name }) => names.includes(name));
    const pages = own.filter((one) => !one.isWords).sort((a, b) => a.x - b.x || a.y - b.y);
    const beside = inRow(board.copy, board.lying, names);
    if (!beside) {
      // Only sentences.
      expect(pages).toHaveLength(0);
      return;
    }
    count += 1;
    board.does([], beside);
    const order = pages.map(({ name }) => name);
    const words = own.filter((one) => one.isWords).sort((a, b) => a.x - b.x || a.y - b.y);
    const says = words.map(({ name }) => board.copy.notes.get(name.slice(1))?.says ?? "");
    // On a board with nothing else, an agent gets the same row.
    const { shown } = board.copy;
    const alone = { ...shown, boxes: shown.boxes.filter(({ name }) => order.includes(name)) };
    const head = says.length === 1 ? ` ${JSON.stringify(says[0])}` : "";
    const told = tellBoard(
      { tree: alone, places: new Map(), notes: [], sizeOf },
      `line up${head}: ${order.join(", ")}`,
      () => "head",
    );
    const { places = {}, notes = [] } = told.beside;
    const [x = 0, y = 0] = places[order[0] ?? ""] ?? [];
    const meant = [
      ...order.map((name) => places[name] ?? [0, 0]),
      ...notes.map(({ at = [0, 0] }) => at),
    ].map((at) => [at[0] - x, at[1] - y]);
    const all = [...order, ...(head === "" ? [] : words.map(({ name }) => name))];
    expect(spread(board.lying, all)).toEqual(meant);
    // Whatever else is selected stands before the first page, one below the other.
    const first = pointOf(board.lying, order[0] ?? "");
    const heads = words.map(({ name }) => board.lying.find((one) => one.name === name) as Lying);
    heads.forEach((one, k) => {
      expect(end(one, 0)).toBeLessThanOrEqual(first[0] - 64);
      expect(one.y).toBeGreaterThanOrEqual(k === 0 ? first[1] : end(heads[k - 1] as Lying, 1));
    });
    // Once more changes nothing.
    expect(inRow(board.copy, board.lying, names)).toBeUndefined();
  });
  expect(count).toBeGreaterThan(900);
});

it("copies several, and the copies lie to each other as the first ones do", () => {
  each("copied", (board, names) => {
    const own = board.lying.filter(({ name }) => names.includes(name));
    const { wide } = spanOf(own);
    const spots = freeNearFor(
      own.map((one) => ({ ...one, x: one.x + wide })),
      board.lying.map(takes),
    );
    const made = copyAll(board.copy, names, spots, board.newId);
    expect(made.names).toHaveLength(names.length);
    const order = own.map(({ name }) => name);
    const before = spread(board.lying, order);
    board.does(made.changes, made.beside);
    const pages = order.filter((name) => !isWords(name));
    // The new pages have the order of the drawing, and so has what lies on the board.
    expect(made.names.slice(pages.length).every(isWords)).toBe(true);
    expect(near(spread(board.lying, made.names))).toEqual(near(before));
  });
});
/** Whole pixels are enough. */
const near = (all: readonly Point[]): readonly Point[] =>
  all.map(([x, y]) => [Math.round(x) + 0, Math.round(y) + 0]);

it("pastes several as they lay to each other, on the same board and on another one", () => {
  each("pasted", (board, names, dice) => {
    const isCut = dice.next() < 0.2;
    const { plain, own } = clipAll(board.copy, board.lying, names, sizeOf, isCut);
    const other = dice.next() < 0.5 ? undefined : boardFor(dice);
    const here = other ?? board;
    const target = { at: [dice.from(-2000, 2000), dice.from(-2000, 2000)] as const };
    const made = pasted(here.lies, plain, target, here.newId, own);
    if ("says" in made) {
      throw new Error(made.says);
    }
    const order = board.lying.filter(({ name }) => names.includes(name));
    const pages = order.filter((one) => !one.isWords);
    const words = order.filter((one) => one.isWords).sort((a, b) => a.y - b.y || a.x - b.x);
    const before = spread(
      board.lying,
      [...pages, ...words].map(({ name }) => name),
    );
    here.does(made.changes, made.beside, true);
    expect(made.takes).toHaveLength(names.length);
    expect(spread(here.lying, made.takes ?? [])).toEqual(before);
    if (other) {
      expectApart(other.lying, "pasted on another board");
    }
  });
});

it("gives a chat the rows of these pages, and they come back in the same rows", () => {
  each("from a chat", (board, names) => {
    const { copy, lying } = board;
    const { plain } = clipAll(copy, lying, names, sizeOf);
    const [pages, words] = [
      names.filter((name) => !isWords(name)),
      names.filter(isWords).map((name) => copy.notes.get(name.slice(1))?.says),
    ];
    const some: Lies = {
      ...board.lies,
      tree: { ...copy.shown, boxes: copy.shown.boxes.filter(({ name }) => pages.includes(name)) },
      notes: [...copy.notes.values()].filter(({ says }) => words.includes(says)),
    };
    const rows = pages.length > 0 ? rowsOf(some) : [];
    rows.forEach((row) => {
      const head = row.says === undefined ? "" : `${JSON.stringify(row.says)}: `;
      expect(plain).toContain(`\n${head}${row.pages.join(", ")}\n`);
    });
    const empty = new Board({ boxes: [], arrows: [] }, {});
    const made = pasted(empty.lies, plain, { at: [0, 0] }, empty.newId);
    if ("says" in made) {
      expect(pages).toHaveLength(0);
    } else {
      empty.does(made.changes, made.beside, true);
      expect(pages.length === 0 ? [] : rowsOf(empty.lies)).toEqual(rows);
      expectApart(empty.lying, "pasted from a chat");
    }
  });
});

it("deletes several, and takes the sentences and places along", () => {
  each("deleted", (board, names) => {
    const { changes, beside, whole } = goneAll(board.copy, names);
    const others = board.lying.filter(({ name }) => !names.includes(name));
    board.does(changes, beside, whole);
    expect(board.lying).toEqual(others);
    expect(board.copy.places.size).toBe(others.filter((one) => !one.isWords).length);
  });
});

it("deletes several, also when what is left of a row meets its own name outside", () => {
  const { tree } = readText(`Page: screen
  Row: row
    "Save": button
    Note: 40 high
  Note: 60 high
    "Later": button
    "Never": button
`);
  const copy = new Copy("a", tree);
  const { changes, whole } = goneAll(copy, ["Page.Row.Save", "Page.Note.Later"]);
  expect(copy.make(changes, undefined, whole && { whole }).wrong).toEqual([]);
  expect(entries(copy.shown).map(({ path }) => path)).toEqual([
    ...["Page", "Page.Note 2", "Page.Note", "Page.Note.Never"],
  ]);
});

it("deletes and copies any boxes of any drawing at once", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    const tree = seed % 3 === 0 ? oddTree(dice) : withSame(dice, oddTree(dice));
    const page = dice.pick(tree.boxes);
    const inIt = entries({ boxes: [page], arrows: [] }).slice(1);
    const all = dice.shuffle(dice.next() < 0.5 && inIt.length > 1 ? inIt : entries(tree));
    const some = all.slice(0, 2 + dice.below(4)).map(({ path }) => path);
    // One that lies in another one of them doesn't count twice.
    const names = some.filter((path) => !some.some((one) => path.startsWith(`${one}.`)));
    const copy = new Copy("a", tree);
    for (const { changes, whole } of [
      goneAll(copy, names),
      { ...copyAll(copy, names, [], () => ""), whole: undefined },
    ]) {
      expect(copy.make(changes, undefined, whole && { whole }).wrong, `${seed}`).toEqual([]);
      copy.undo();
      expect(equal(copy.shown, tree), `${seed}`).toBe(true);
    }
  }
});
