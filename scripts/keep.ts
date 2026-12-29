// Boards as a version of this package writes them, into a folder of kept/: see the README.md there. Whoever raises KNOWS runs
// it once: bun run keep. And a version from before the first number has written its own, out of a folder with its
// package.json, src and drawings: bun scripts/keep.ts 2026.12.2 <that folder>
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Entry, Tree } from "#bones/tree";
import type { Room } from "#board/room";
import { KNOWS } from "#board/stored";
import type { Sent, Start } from "#board/wire";
import { EMPTY, type Kept, meaningOf } from "./keep/board";
import { BEFORE_NUMBERS, PINS, USED } from "./keep/used";
import { wordsOf } from "./keep/words";

/** What all versions have in common. */
interface Version {
  /** The first one had no threads, so nobody could follow a pin. */
  readonly Room: new (
    start?: Start,
    now?: () => number,
  ) => Pick<Room, "n" | "tree" | "take" | "start"> & Partial<Pick<Room, "follow">>;
  readonly entries: (tree: Tree) => readonly Entry[];
  readonly writeText: (tree: Tree) => string;
}

const [name = String(KNOWS), from = "."] = process.argv.slice(2);
const isOurs = from === ".";
const load = async <T>(path: string): Promise<T> => (await import(resolve(from, path))) as T;
const { entries, writeText } = await load<Version>("src/bones/index.ts");
const { Room: Server } = await load<Version>("src/board/index.ts");
// The same strokes always give the same files.
let chance = 0;
Math.random = () => (++chance * 0.137) % 1;

const clock = (): number => 0;
/** As it comes back from where a server has stored it. */
const stored = (room: Pick<Room, "start">): Start =>
  JSON.parse(JSON.stringify(room.start())) as Start;
const roomOf = (start: Start) => new Server(start, clock);
function keep(start: Start, { pins = [], strokes = [] }: Partial<Kept> = {}): Kept {
  const { tree } = roomOf(start);
  return { start, boxes: meaningOf(entries(tree)), arrows: tree.arrows, pins, strokes };
}
/** The board that people have used, as far as this version knows what they say. */
function used(): Kept {
  const order = [...BEFORE_NUMBERS, ...Array.from({ length: KNOWS }, (_, k) => String(k + 1))];
  const known = USED.filter(({ since }) => order.indexOf(since) <= order.indexOf(name));
  let room = roomOf(EMPTY);
  const strokes = known.map(({ since: _since, by, behind = 0, isAfterStart, ...drawn }) => {
    room = isAfterStart ? roomOf(stored(room)) : room;
    const page = by.isAgent ? `agent:${by.id}:1` : `page ${by.name}`;
    const sent: Sent = { ...drawn, page, at: room.n - behind };
    const { stroke, wrong } = room.take(sent, by, 0);
    if (!stroke || wrong.length > 0) {
      throw new Error(`${drawn.id}: ${wrong.join(", ")}`);
    }
    return { by, sent };
  });
  const pins = PINS.flatMap(([after, on]) => {
    const n = 1 + known.findIndex(({ id }) => id === after);
    return n > 0 && room.follow ? [{ on, n, now: room.follow(on, n) }] : [];
  });
  return keep(stored(room), { pins, strokes });
}

const folder = join("kept", name);
const list = join(folder, "words.json");
const words = isOurs ? wordsOf() : [];
const before = existsSync(list) ? (JSON.parse(readFileSync(list, "utf8")) as string[]) : words;
if (before.join("\n") !== words.join("\n")) {
  throw new Error(
    `${folder}/ stands for other words. Raise KNOWS in src/board/stored.ts first. Only when that number is as new as your word, delete the folder instead.`,
  );
}
mkdirSync(folder, { recursive: true });
const write = (file: string, what: unknown): void =>
  writeFileSync(join(folder, `${file}.json`), JSON.stringify(what));
for (const file of readdirSync(join(from, "drawings"))) {
  const { default: drawing } = await load<{ default: Tree }>(`drawings/${file}`);
  write(file.replace(".ts", ""), keep(stored(roomOf({ ...EMPTY, text: writeText(drawing) }))));
}
const board = used();
write("used", board);
if (isOurs) {
  // Somebody has changed this one by hand, and written what nobody knows.
  const text = `${board.start.text}\nOdd: shimmers\n`;
  write("by-hand", keep(stored(roomOf({ ...board.start, text }))));
  write("words", words);
}
execFileSync("node_modules/.bin/oxfmt", ["--write", folder]);
console.log(`${folder}/ has ${readdirSync(folder).length} files.`);
