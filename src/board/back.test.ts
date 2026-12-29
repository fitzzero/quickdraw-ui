// Everything taken back and done again, step by step. The board always has to say what it said there before.
import { expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";
import { entries } from "#bones/tree";
import { Copy } from "#board/copy";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import type { Beside } from "#board/wire";

type Stroke = readonly [changes: readonly Change[], beside?: Beside];
const ME = { id: "me", name: "Me" };

/** The drawing, where its pages lie, and the sentences. */
const says = ({ shown, places, notes }: Copy): string =>
  JSON.stringify([
    writeText(shown),
    shown.boxes.map(({ name }) => places.get(name)),
    [...notes.values()].map(({ id, says: words, at }) => [id, words, at]).sort(),
  ]);
/** Whatever waits goes to the room and comes back. */
function send(copy: Copy, room: Room): void {
  for (let sent = copy.next(); sent; sent = copy.next()) {
    const { stroke, wrong } = room.take(sent, ME);
    if (stroke) {
      copy.hear(stroke);
    }
    copy.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
  }
}
/** Does all of it, takes it back and does it again. What comes back is the first step that was wrong. */
function thereAndBack(strokes: Iterable<Stroke>, copy: Copy, rest: () => void): string | undefined {
  const seen = [says(copy)];
  for (const stroke of strokes) {
    copy.make(...stroke);
    rest();
    if (says(copy) !== seen.at(-1)) {
      seen.push(says(copy));
    }
  }
  for (let k = seen.length - 2; k >= 0; k--) {
    copy.undo();
    rest();
    if (says(copy) !== seen[k]) {
      return `undo ${k + 1}: ${says(copy)}, and not ${seen[k]}`;
    }
  }
  for (let k = 1; k < seen.length; k++) {
    copy.undo(true);
    rest();
    if (says(copy) !== seen[k]) {
      return `redo ${k}: ${says(copy)}, and not ${seen[k]}`;
    }
  }
  return undefined;
}
const nothing = (): void => {};
const page = (at: number): Stroke => [
  [{ do: "add", box: { name: "Page", kind: "screen" } }],
  { places: { Page: [at, 0] } },
];
const add = (into: string): Stroke => [[{ do: "add", into, box: { name: "Box" } }]];
const rename = (box: string, name: string): Stroke => [[{ do: "rename", box, name }]];

it("knows two boxes apart that had the same name, one after the other", () => {
  const top: Stroke = [[{ do: "set", box: "Page.Box", facts: { over: "Page", wide: 200 } }]];
  const gone: Stroke = [[{ do: "remove", box: "Page.Box" }]];
  const drawn = [page(0), add("Page"), rename("Page.Box", "Photo"), add("Page"), top, gone];
  expect(thereAndBack(drawn, new Copy("a"), nothing)).toBeUndefined();
  // And two pages: each goes back to where it was.
  const pages = [page(10), rename("Page", "Home"), page(500), rename("Page", "Shop")];
  expect(thereAndBack(pages, new Copy("a"), nothing)).toBeUndefined();
});

it("anchors unplaced pages where they stood on the first placed stroke, and undo takes only the one back", () => {
  const text = ["A", "B", "C", "D"].map((name) => `${name}: screen, 390 x 844\n`).join("");
  const seen = new Map<string, readonly [number, number]>([
    ["A", [0, 0]],
    ["B", [480, 0]],
    ["C", [960, 0]],
    ["D", [0, 974]],
  ]);
  // Moving one page anchors the others in their two rows, and undoing moves only that one back.
  const room = new Room({ n: 0, text, beside: {} }, () => 0);
  const ada = new Copy("ada", room.start());
  ada.make([], { places: { A: [50, 20] } }, { seen });
  expect(ada.places.get("A")).toEqual([50, 20]);
  expect(ada.places.get("B")).toEqual([480, 0]);
  expect(ada.places.get("C")).toEqual([960, 0]);
  expect(ada.places.get("D")).toEqual([0, 974]);
  send(ada, room);
  // Somebody else moves B meanwhile; Ada's undo still moves only A back without warning about B.
  const ben = room.take(
    { id: "b1", page: "ben", at: room.n, changes: [], beside: { places: { B: [520, 10] } } },
    { id: "ben", name: "Ben" },
  ).stroke;
  if (ben) {
    ada.hear(ben);
  }
  const undone = ada.undo();
  expect(undone.stays).toEqual([]);
  expect(ada.places.get("A")).toEqual([0, 0]);
  expect(ada.places.get("B")).toEqual([520, 10]);
  expect(ada.places.get("D")).toEqual([0, 974]);

  // Placing a sentence on a text-only board also anchors all pages, and undo removes the sentence.
  const wordsCopy = new Copy("ada", { n: 0, text, beside: {} });
  wordsCopy.make([], { notes: [{ id: "n1", says: "Hello", at: [420, 10] }] }, { seen });
  expect(wordsCopy.places.get("D")).toEqual([0, 974]);
  wordsCopy.undo();
  expect(wordsCopy.notes.size).toBe(0);
  expect(wordsCopy.places.size).toBe(0);

  // When another placed item arrived meanwhile, the anchored pages stay where they stood.
  const keptCopy = new Copy("ada", { n: 0, text, beside: {} });
  keptCopy.make([], { notes: [{ id: "n1", says: "Hello", at: [420, 10] }] }, { seen });
  keptCopy.hear({
    n: 1,
    id: "b2",
    page: "ben",
    by: { id: "ben", name: "Ben" },
    changes: [],
    beside: { notes: [{ id: "n2", says: "World", at: [420, 60] }] },
  });
  keptCopy.undo();
  expect(keptCopy.notes.has("n1")).toBe(false);
  expect(keptCopy.places.get("A")).toEqual([0, 0]);
  expect(keptCopy.places.get("D")).toEqual([0, 974]);
});

function* randomStrokes(copy: Copy, dice: Dice): Generator<Stroke> {
  for (let k = 1; k <= 14; k++) {
    yield randomStroke(copy, dice, k);
  }
}
const NAMES = ["Box", "Photo", "Head", "Page", "Card"];
function randomStroke({ shown }: Copy, dice: Dice, k: number): Stroke {
  const all = entries(shown);
  const inside = all.filter(({ path }) => path.includes("."));
  const what = dice.next();
  if (all.length === 0 || what < 0.12) {
    return page(k * 10);
  }
  const any = dice.pick(all).path;
  if (inside.length === 0 || what < 0.45) {
    return [[{ do: "add", into: any, box: { name: "Box", high: 40 + k } }]];
  }
  const box = dice.pick(inside).path;
  if (what < 0.62) {
    return rename(any, dice.pick(NAMES));
  }
  if (what < 0.72) {
    return [[{ do: "set", box, facts: { wide: 100 + k } }]];
  }
  if (what < 0.84) {
    const others = all.filter(({ path }) => path !== box && !path.startsWith(`${box}.`));
    return [[{ do: "move", box, into: dice.pick(others).path }]];
  }
  if (what < 0.94) {
    const gone = dice.next() < 0.2 ? any : box;
    // A page takes its place along.
    return gone.includes(".")
      ? [[{ do: "remove", box: gone }]]
      : [[{ do: "remove", box: gone }], { places: { [gone]: null } }];
  }
  const words = dice.next() < 0.3 ? null : `Words ${k}`;
  return [[], { notes: [{ id: dice.pick(["a", "b"]), says: words, at: [k, 0] }] }];
}

// It takes a second for each, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });
const MANY = 100;
const all = ["alone", "with a room"].flatMap((where) =>
  [1, 101, 201, 301, 401].map((first) => [where, first] as const),
);

it.each(all)("takes anything back, and does it again: %s, %i", (where, first) => {
  for (let seed = first; seed < first + MANY; seed++) {
    const dice = new Dice(seed);
    const room = new Room({ n: 0, text: "", beside: {} }, () => 0);
    const copy = new Copy("a", room.start());
    // Mostly the answer is there before the next stroke, and sometimes it isn't.
    const rest =
      where === "alone" ? nothing : () => (dice.next() < 0.7 ? send(copy, room) : nothing());
    expect(thereAndBack(randomStrokes(copy, dice), copy, rest), `seed ${seed}`).toBeUndefined();
  }
});
