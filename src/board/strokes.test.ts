// Three pages at one board, over a line that loses, repeats and delays, and breaks at any moment. In the end
// all of them have to be the same, and nobody's box may be missing or be there twice.
import { expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";
import { type Box, entries, type Tree } from "#bones/tree";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import { clone, Way } from "#board/shaky";
import type { Sent } from "#board/wire";
import { type Follow, Strokes } from "#board/strokes";

vi.setConfig({ testTimeout: 60_000 });

const BEGIN = "Home: screen, 390 x 844, 1 thick\n  Head: 2 thick\n  List: 3 thick\n";
/** Whatever has been answered by now gets to where somebody waits for it. */
async function rest(): Promise<void> {
  for (let k = 0; k < 4; k++) {
    // eslint-disable-next-line no-await-in-loop -- One after the other is what this is about.
    await Promise.resolve();
  }
}

const marked = (tree: Tree): ReadonlyMap<number, string> =>
  new Map(entries(tree).map(({ box, path }) => [box.thick ?? -1, path]));

/** Each box has a number of its own, whatever its name is and wherever it goes. */
class Table {
  room = new Room({ n: 0, text: BEGIN, beside: {} });
  readonly ways = ["Ada", "Ben", "Cleo"].map((name) => new Way(name));
  readonly pages: readonly Strokes[];
  readonly drawn = new Set<number>();
  private count = 100;
  private readonly dice: Dice;

  constructor(dice: Dice) {
    this.dice = dice;
    this.pages = this.ways.map((way) => {
      let before = new Map<number, string>() as ReadonlyMap<number, string>;
      const page: Strokes = new Strokes(way, {
        say: () => {},
        settle: (to: Follow) => {
          const after = marked(page.copy.shown);
          for (const [mark, path] of before) {
            expect(to(path), `where ${path} went`).toBe(after.get(mark));
          }
          before = after;
        },
      });
      page.open();
      return page;
    });
  }
  draw(k: number): void {
    const { dice } = this;
    const page = this.pages[k] as Strokes;
    const paths = [...marked(page.copy.shown).values()];
    const inside = paths.filter((path) => path.includes("."));
    const what = inside.length === 0 ? 0 : dice.next();
    if (paths.length === 0) {
      return;
    }
    const box: Box = { name: dice.pick(["Box", "Box", "Text", "Row"]), thick: ++this.count };
    const any = dice.pick(paths);
    const one = inside.length === 0 ? any : dice.pick(inside);
    const change: Change =
      what < 0.6
        ? { do: "add", into: any, box }
        : what < 0.75
          ? { do: "set", box: one, facts: { wide: 100 + dice.below(800) } }
          : what < 0.9
            ? { do: "rename", box: one, name: dice.pick(["Box", "Save", "Row"]) }
            : { do: "move", box: one, into: any };
    if (page.make([change]) && change.do === "add") {
      this.drawn.add(this.count);
    }
  }
  /** The next one of this page arrives at the server, and sometimes it arrives twice. */
  take(k: number): void {
    const way = this.ways[k] as Way;
    const sent = way.there.shift();
    if (!sent) {
      return;
    }
    if (this.dice.next() < 0.1) {
      way.there.unshift(clone(sent));
    }
    const before = this.room.n;
    const { stroke, isTaken, wrong } = this.room.take(sent, way.who);
    if (stroke && stroke.n > before) {
      for (const one of this.ways.filter(({ isUp }) => isUp)) {
        one.back.push(() => one.heard(clone(stroke)));
      }
    }
    way.tell(sent.id, { ...(stroke && { n: stroke.n }), ...(isTaken && { isTaken }), wrong });
  }
  hear(k: number): void {
    this.ways[k]?.back.shift()?.();
  }
  cut(k: number): void {
    this.ways[k]?.cut(this.dice.next() < 0.6);
  }
  join(k: number): void {
    this.ways[k]?.join(this.room.start());
  }
  /** Somebody finally notices that an answer will never come. */
  give(k: number): void {
    this.ways[k]?.broken.shift()?.();
  }
  /** The server starts again with all that it has kept. */
  restart(): void {
    this.room = new Room(clone(this.room.start()));
    for (const way of this.ways) {
      way.cut(true);
    }
  }
  get isQuiet(): boolean {
    return (
      this.ways.every(
        ({ there, back, broken }) => there.length + back.length + broken.length === 0,
      ) &&
      this.pages.every(
        ({ copy, hasCome, isWaiting }) => copy.mine.length === 0 && hasCome && !isWaiting,
      )
    );
  }
}

it.each([1, 101, 201, 301])(
  "loses nothing and draws nothing twice, whenever a line breaks: %i",
  async (first) => {
    for (let seed = first; seed < first + 100; seed++) {
      const dice = new Dice(seed);
      const table = new Table(dice);
      const often = [
        "draw",
        "draw",
        "draw",
        "take",
        "take",
        "take",
        "hear",
        "hear",
        "hear",
        "hear",
      ] as const;
      const seldom = ["join", "join", "give", "cut", "restart"] as const;
      [0, 1, 2].forEach((k) => table.join(k));
      for (let step = 0; step < 90; step++) {
        const k = dice.below(3);
        const what = dice.next() < 0.88 ? dice.pick(often) : dice.pick(seldom);
        table[what](k);
        // eslint-disable-next-line no-await-in-loop -- One step after the other.
        await rest();
      }
      let turns = 0;
      while (!table.isQuiet && turns < 3000) {
        const k = turns++ % 3;
        table.join(k);
        table[dice.pick(["take", "hear", "give"] as const)](k);
        // eslint-disable-next-line no-await-in-loop -- One step after the other.
        await rest();
      }
      expect(turns, `seed ${seed}`).toBeLessThan(3000);
      const text = writeText(table.room.tree);
      for (const { copy } of table.pages) {
        expect(writeText(copy.shown), `seed ${seed}`).toBe(text);
      }
      const all = entries(table.room.tree).map(({ box }) => box.thick ?? -1);
      expect(new Set(all).size, `seed ${seed}`).toBe(all.length);
      expect(
        [...table.drawn].filter((mark) => !all.includes(mark)),
        `seed ${seed}`,
      ).toEqual([]);
    }
  },
);

/** One page alone at its board, that says what it hears. */
async function oneAt(room: Room): Promise<{ way: Way; page: Strokes; said: string[] }> {
  const [way, said] = [new Way("Ada"), [] as string[]];
  const page = new Strokes(way, { say: (what) => said.push(what), settle: () => {} });
  page.open();
  // What somebody draws before the board is there waits for it.
  expect(page.hasCome).toBe(false);
  way.join(room.start());
  way.back.shift()?.();
  await rest();
  expect(page.hasCome).toBe(true);
  return { way, page, said };
}
/** The server takes all that has arrived, and the page hears of it. */
async function goOn(room: Room, way: Way): Promise<void> {
  while (way.there.length > 0) {
    const sent = way.there.shift() as Sent;
    const { stroke, isTaken, wrong } = room.take(sent, way.who);
    if (stroke) {
      way.heard(clone(stroke));
    }
    way.tell(sent.id, { ...(stroke && { n: stroke.n }), ...(isTaken && { isTaken }), wrong });
    way.back.shift()?.();
    // eslint-disable-next-line no-await-in-loop -- The next one only goes after that.
    await rest();
  }
}
const add = (name: string): readonly Change[] => [{ do: "add", into: "Home", box: { name } }];
const begin = (): Room => new Room({ n: 0, text: BEGIN, beside: {} });

it("sends nothing while nobody knows whether the last one arrived, and then the same one again", async () => {
  const room = begin();
  const { way, page } = await oneAt(room);
  page.make(add("One"));
  way.cut(true);
  way.broken.shift()?.();
  await rest();
  expect(page.isWaiting).toBe(true);
  page.make(add("Two"));
  page.make(add("Three"));
  await rest();
  expect(way.sent).toHaveLength(1);
  way.join(room.start());
  way.back.shift()?.();
  await rest();
  expect(page.isWaiting).toBe(false);
  expect(way.sent).toHaveLength(2);
  expect(way.sent[1]?.id).toBe(way.sent[0]?.id);
  await goOn(room, way);
  expect(writeText(room.tree)).toMatch(/One\n {2}Two\n {2}Three\n$/);
  expect(way.sent).toHaveLength(4);
});

it("goes on when the board is back before somebody notices that the answer won't come", async () => {
  const room = begin();
  const { way, page } = await oneAt(room);
  page.make(add("One"));
  // It arrived, but the answer didn't.
  room.take(way.there.shift() as Sent, way.who);
  way.cut(true);
  way.join(room.start());
  way.back.shift()?.();
  await rest();
  page.make(add("Two"));
  way.broken.shift()?.();
  await rest();
  expect(page.isWaiting).toBe(false);
  await goOn(room, way);
  expect(writeText(room.tree)).toMatch(/One\n {2}Two\n$/);
  expect(writeText(page.copy.shown)).toBe(writeText(room.tree));
});

it("says who holds what somebody wants to take away, and gives it back", async () => {
  const room = begin();
  const { way, page, said } = await oneAt(room);
  room.hold({ box: "Home.Head", does: "types" }, { id: "b", name: "Ben" }, "page Ben");
  page.make([{ do: "remove", box: "Home.Head" }]);
  expect(writeText(page.copy.shown)).not.toContain("Head");
  page.make(add("One"));
  await goOn(room, way);
  expect(said).toEqual(["Ben is typing in Head right now"]);
  expect(writeText(page.copy.shown)).toMatch(/Head: 2 thick\n {2}List: 3 thick\n {2}One\n$/);
  expect(writeText(page.copy.shown)).toBe(writeText(room.tree));
});

it("goes on until everything has arrived, also when nobody looks at the board any more", async () => {
  const room = begin();
  const { way, page } = await oneAt(room);
  let isLeft = false;
  way.onLeave = () => {
    isLeft = true;
  };
  page.make(add("One"));
  page.make(add("Two"));
  page.close();
  way.cut(true);
  way.broken.shift()?.();
  await rest();
  expect(isLeft).toBe(false);
  way.join(room.start());
  way.back.shift()?.();
  await rest();
  await goOn(room, way);
  expect(writeText(room.tree)).toMatch(/One\n {2}Two\n$/);
  expect(isLeft).toBe(true);
});
