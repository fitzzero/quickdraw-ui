// Three pages at one board, over a line that loses, repeats and delays, and breaks at any moment. In the end
// all of them have to be the same, and nobody's box may be missing or be there twice.
import { expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";
import { type Box, entries, type Tree } from "#bones/tree";
import { oddTree, withSame } from "#board/drawings";
import { gone } from "#board/gone";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import { clone, Way } from "#board/shaky";
import { Strokes } from "#board/strokes";
import { play, rest, Table } from "#board/table";
import type { Sent } from "#board/wire";

vi.setConfig({ testTimeout: 60_000 });

const BEGIN = "Home: screen, 390 x 844, 1 thick\n  Head: 2 thick\n  List: 3 thick\n";
/** Each box has a number of its own, whatever its name is and wherever it goes. */
const marked = (tree: Tree): ReadonlyMap<number, string> =>
  new Map(entries(tree).map(({ box, path }) => [box.thick ?? -1, path]));

/** Draws a box with this number, or changes one that is there. Says whether the box is there now. */
function drawOne(page: Strokes, dice: Dice, thick: number): boolean {
  const paths = [...marked(page.copy.shown).values()];
  const inside = paths.filter((path) => path.includes("."));
  const what = inside.length === 0 ? 0 : dice.next();
  if (paths.length === 0) {
    return false;
  }
  const box: Box = { name: dice.pick(["Box", "Box", "Text", "Row"]), thick };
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
  return page.make([change]) && change.do === "add";
}

it.each([1, 101, 201, 301])(
  "loses nothing and draws nothing twice, whenever a line breaks: %i",
  async (first) => {
    for (let seed = first; seed < first + 100; seed++) {
      const dice = new Dice(seed);
      const before = new Map<Strokes, ReadonlyMap<number, string>>();
      const table = new Table(dice, { n: 0, text: BEGIN, beside: {} }, (page, to) => {
        const after = marked(page.copy.shown);
        for (const [mark, path] of before.get(page) ?? []) {
          expect(to(path), `where ${path} went`).toBe(after.get(mark));
        }
        before.set(page, after);
      });
      const drawn = new Set<number>();
      let mark = 100;
      const turns = await play(table, dice, (page) => {
        mark += 1;
        if (drawOne(page, dice, mark)) {
          drawn.add(mark);
        }
      });
      expect(turns, `seed ${seed}`).toBeLessThan(3000);
      const text = writeText(table.room.tree);
      for (const { copy } of table.pages) {
        expect(writeText(copy.shown), `seed ${seed}`).toBe(text);
      }
      const all = entries(table.room.tree).map(({ box }) => box.thick ?? -1);
      expect(new Set(all).size, `seed ${seed}`).toBe(all.length);
      expect(
        [...drawn].filter((one) => !all.includes(one)),
        `seed ${seed}`,
      ).toEqual([]);
    }
  },
);

/** Deletes a box or a page, shows a part of one somewhere else, draws, renames, moves, or takes that back. */
function cutOne(page: Strokes, dice: Dice): void {
  const { shown } = page.copy;
  const all = entries(shown);
  if (all.length === 0) {
    page.make([{ do: "add", box: { name: "Page" } }], { places: { Page: [dice.below(900), 5] } });
    return;
  }
  const [one, two] = [dice.pick(all).path, dice.pick(all).path];
  const name = dice.pick(["Box", "Card", "Side", "Home"]);
  const what = dice.next();
  if (what < 0.35) {
    const { changes, whole } = gone(shown, one);
    page.make(changes, one.includes(".") ? {} : { places: { [one]: null } }, whole);
  } else if (what < 0.75) {
    const box = { name, ...(what < 0.55 ? { same: two } : { high: 40 }) };
    page.make([{ do: "add", into: one, box }]);
  } else if (what < 0.88) {
    page.make([
      what < 0.82 ? { do: "rename", box: one, name } : { do: "move", box: one, into: two },
    ]);
  } else if (what < 0.92) {
    page.make([], { places: { [one.split(".")[0] ?? one]: [dice.below(900), 9] } });
  } else {
    page.undo(dice.next() < 0.3);
  }
}
it("deletes pages while others begin to show parts of them, and in the end all see the same", async () => {
  for (let seed = 1; seed <= 50; seed++) {
    const dice = new Dice(seed);
    const tree = withSame(dice, oddTree(dice));
    // Somebody has put every other page somewhere. The rest has no place of its own yet.
    const some = tree.boxes.filter((_, k) => k % 2 === 0);
    const places = Object.fromEntries(some.map(({ name }, k) => [name, [k * 500, 0]]));
    const beside = { places: places as Record<string, [number, number]> };
    const table = new Table(dice, { n: 0, text: writeText(tree), beside });
    // eslint-disable-next-line no-await-in-loop -- One board after the other.
    const turns = await play(table, dice, (page) => cutOne(page, dice));
    expect(turns, `seed ${seed}`).toBeLessThan(3000);
    const { room } = table;
    for (const { copy } of table.pages) {
      expect(writeText(copy.shown), `seed ${seed}`).toBe(writeText(room.tree));
      for (const { name } of room.tree.boxes) {
        expect(copy.places.get(name), `seed ${seed}, ${name}`).toEqual(room.places.get(name));
      }
    }
  }
});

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
const begin = (): Room => new Room({ n: 0, text: BEGIN, beside: {} }, () => 0);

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

it("brings a held box back once when its deletion is undone before refusal", async () => {
  const room = new Room(
    {
      n: 0,
      text: BEGIN,
      beside: { notes: [{ id: "r1", says: "Keep this", on: "Home.Head", by: "Ben" }] },
    },
    () => 0,
  );
  const { way, page, said } = await oneAt(room);
  room.hold({ box: "Home.Head", does: "types" }, { id: "b", name: "Ben" }, "page Ben");
  page.make([{ do: "remove", box: "Home.Head" }], { notes: [{ id: "r1", says: null }] });
  page.undo(false);
  page.make([{ do: "add", into: "Home.Head", box: { name: "Child" } }]);
  await goOn(room, way);
  expect(said).toEqual(["Ben is typing in Head right now"]);
  expect(writeText(page.copy.shown)).not.toContain("Head 2");
  expect(writeText(page.copy.shown)).toContain("Child");
  expect(writeText(page.copy.shown)).toBe(writeText(room.tree));
  expect([...page.copy.notes.values()]).toEqual([...room.notes.values()]);
  expect(room.notes.get("r1")?.on).toBe("Home.Head");
});

it("heals itself without error when two strokes arrive swapped or one is lost", async () => {
  for (const mode of ["swapped", "lost"] as const) {
    const room = begin();
    let follows = 0;
    const [way, said] = [new Way("Ada"), [] as string[]];
    const baseFollow = way.follow.bind(way);
    way.follow = (heard) => {
      follows += 1;
      return baseFollow(heard);
    };
    const page = new Strokes(way, { say: (what) => said.push(what), settle: () => {} });
    page.open();
    way.join(room.start());
    way.back.shift()?.();
    // eslint-disable-next-line no-await-in-loop -- One case after the other.
    await rest();
    expect(follows).toBe(1);

    const ben = { id: "ben", name: "Ben" };
    const s1 = room.take({ id: "b1", page: "pB", at: 0, changes: add("First") }, ben).stroke;
    const s2 = room.take({ id: "b2", page: "pB", at: 1, changes: add("Second") }, ben).stroke;
    const s3 = room.take({ id: "b3", page: "pB", at: 2, changes: add("Third") }, ben).stroke;
    expect(s1 && s2 && s3).toBeDefined();

    way.heard(clone(s2 as NonNullable<typeof s2>));
    expect(follows).toBe(2);
    page.make(add("Mine"));
    if (mode === "swapped") {
      way.heard(clone(s1 as NonNullable<typeof s1>));
    }
    way.heard(clone(s3 as NonNullable<typeof s3>));
    expect(follows).toBe(2);

    way.heard(clone(room.start()));
    // eslint-disable-next-line no-await-in-loop -- Wait for queued send after healing.
    await rest();
    // eslint-disable-next-line no-await-in-loop -- Let the server take what was drawn meanwhile.
    await goOn(room, way);
    expect(said, mode).toEqual([]);
    expect(writeText(page.copy.shown), mode).toBe(writeText(room.tree));
    for (const name of ["First", "Second", "Third", "Mine"]) {
      expect(writeText(room.tree), `${mode}: ${name}`).toContain(`  ${name}\n`);
    }
  }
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
