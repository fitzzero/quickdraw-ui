// Each version reads what the ones before it have written, and says so when it can write something new. The boards in kept/
// were written by real versions. kept/README.md says what to do when one of these tests is red.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { entries } from "#bones/tree";
import { Room } from "#board/room";
import { KNOWS } from "#board/stored";
import type { Start } from "#board/wire";
import { EMPTY, type Kept, meaningOf } from "./keep/board";
import { saidIn, wordsOf } from "./keep/words";

const read = (path: string): unknown => JSON.parse(readFileSync(`kept/${path}`, "utf8"));
const FOLDERS = readdirSync("kept").filter((name) => !name.endsWith(".md"));
const BOARDS = FOLDERS.flatMap((folder) =>
  readdirSync(`kept/${folder}`)
    .filter((name) => name !== "words.json")
    .map((name) => [`${folder}/${name}`, folder, read(`${folder}/${name}`) as Kept] as const),
);
/** This version, in kept/. */
const OURS = String(KNOWS);

const roomOf = (start: Start): Room => new Room(start, () => 0);
const stored = (room: Room): Start => JSON.parse(JSON.stringify(room.start())) as Start;
/** What a board says, whatever its form is. The order of the arrows says nothing. */
const meansOf = ({ tree }: Room): unknown => ({
  boxes: meaningOf(entries(tree)),
  arrows: new Set(tree.arrows.map((one) => JSON.stringify(one))),
});
const saidBy = ({ boxes, arrows }: Kept): unknown => ({
  boxes,
  arrows: new Set(arrows.map((one) => JSON.stringify(one))),
});
/** Each run of a server has a number of its own, by chance. */
const withoutRuns = ({ runs: _runs, ...start }: Start): Start => start;

it("has boards from each version that somebody may still have", () => {
  // The first two are from before there was a number.
  expect(FOLDERS).toEqual(
    expect.arrayContaining([
      "2026.12.1",
      "2026.12.2",
      ...Array.from({ length: KNOWS }, (_, k) => String(k + 1)),
    ]),
  );
  expect(BOARDS.filter(([, , { strokes }]) => strokes.length > 0)).toHaveLength(FOLDERS.length);
});

describe.each(BOARDS)("kept/%s", (_, folder, kept) => {
  const { start, pins, strokes } = kept;

  it("opens, and means what it meant", () => {
    const room = roomOf(start);
    expect(room.wrong).toEqual([]);
    expect(meansOf(room)).toEqual(saidBy(kept));
    expect(room.beside()).toEqual({ places: {}, notes: [], ...start.beside });
  });

  it("means the same when this version has stored it again", () => {
    const room = roomOf(stored(roomOf(start)));
    expect(room.wrong).toEqual([]);
    expect(meansOf(room)).toEqual(saidBy(kept));
    expect(room.beside()).toEqual(roomOf(start).beside());
    expect(room.start().original).toEqual(start.original);
  });

  it("knows where the pins of its threads are", () => {
    for (const room of [roomOf(start), roomOf(stored(roomOf(start)))]) {
      expect(pins.map(({ on, n }) => room.follow(on, n))).toEqual(pins.map(({ now }) => now));
    }
  });

  it.runIf(strokes.length > 0)("comes out the same when its pages send all of it again", () => {
    const room = roomOf(EMPTY);
    for (const { sent, by } of strokes) {
      expect(room.take(sent, by), sent.id).toMatchObject({ stroke: { id: sent.id }, wrong: [] });
    }
    expect(meansOf(room)).toEqual(saidBy(kept));
    expect(room.beside()).toEqual(roomOf(start).beside());
    expect(pins.map(({ on, n }) => room.follow(on, n))).toEqual(pins.map(({ now }) => now));
    if (folder === OURS) {
      expect(withoutRuns(stored(room))).toEqual(withoutRuns(start));
    }
  });

  it.runIf(folder === OURS)("is written to the letter as by whoever has the same number", () => {
    // An older version with this number reads whatever we write now.
    expect(withoutRuns(stored(roomOf(start)))).toEqual(withoutRuns(start));
  });
});

describe("the number of what a version knows", () => {
  const listOf = (folder: string): readonly string[] => read(`${folder}/words.json`) as string[];

  it("goes up when a stored board or a stroke can say something new", () => {
    expect(wordsOf(), "Is there a new word? Then kept/README.md says what to do.").toEqual(
      listOf(OURS),
    );
  });
  it("stands for all words of the numbers before it as well", () => {
    for (let number = 2; number <= KNOWS; number++) {
      const now = listOf(String(number));
      expect(listOf(String(number - 1)).filter((word) => !now.includes(word))).toEqual([]);
    }
  });
  it("has every free text among those that a board counts", () => {
    const free = wordsOf().filter((word) => /^(?:drawing|start\.beside)\b.*: string$/.test(word));
    expect(free, "Is there a new one? Then src/board/limits.ts has to count it as well.").toEqual([
      ...["does", "from", "to"].map((name) => `drawing.arrows[].${name}: string`),
      ...[
        "as",
        "as[]",
        "for",
        "moreWords[]",
        "name",
        "near[].to",
        "onlyIn",
        "onlyIn[]",
        "over",
        "same",
        "words",
      ].map((name) => `drawing.boxes[].${name}: string`),
      ...["by", "id", "on", "says", "step.looks[]", "step.shows[]"].map(
        (name) => `start.beside.notes[].${name}: string`,
      ),
    ]);
  });
  it("has a board with each of its words, so the versions after it have to read them", () => {
    const words = listOf(OURS);
    const said = BOARDS.filter(([, folder]) => folder === OURS).flatMap(([, , kept]) => [
      ...saidIn(words, "start", kept.start),
      ...saidIn(words, "drawing", roomOf(kept.start).tree),
      ...kept.strokes.flatMap(({ sent }) => [...saidIn(words, "sent", sent)]),
    ]);
    expect(words.filter((word) => !said.includes(word))).toEqual([]);
  });
});
