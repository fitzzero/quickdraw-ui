// A server that is one version older than this one. It's made up out of our own sources: it knows one word less, and so its
// number is one less. During a deploy, both of them open the same boards for a while.
import { build, type Plugin } from "esbuild";
import { readFile } from "node:fs/promises";
import { beforeAll, expect, it } from "vitest";
import { Room } from "#board/room";
import { KNOWS } from "#board/stored";
import type { Start } from "#board/wire";

/** What it doesn't know yet, by the file. */
const NOT_YET: Readonly<Record<string, readonly (readonly [says: string, before: string])[]>> = {
  "bones/words.ts": [
    ['["example", () => ({ example: true })],', ""],
    ['word === "example" && quoted !== undefined', "false"],
  ],
  "board/stored.ts": [[`KNOWS = ${KNOWS};`, `KNOWS = ${KNOWS - 1};`]],
};
const older: Plugin = {
  name: "older",
  setup({ onLoad }) {
    onLoad({ filter: /\/src\/(?:bones\/words|board\/stored)\.ts$/ }, async ({ path }) => {
      let contents = await readFile(path, "utf8");
      const [, file = ""] = path.split("/src/");
      for (const [says, before] of NOT_YET[file] ?? []) {
        expect(contents.split(says), says).toHaveLength(2);
        contents = contents.replace(says, before);
      }
      return { contents, loader: "ts" };
    });
  },
};
let Older: typeof Room;
beforeAll(async () => {
  const { outputFiles } = await build({
    ...{ entryPoints: ["src/board/index.ts"], bundle: true, write: false, format: "esm" },
    plugins: [older],
  });
  const code = Buffer.from(outputFiles[0]?.contents ?? "").toString("base64");
  ({ Room: Older } = (await import(/* @vite-ignore */ `data:text/javascript;base64,${code}`)) as {
    Room: typeof Room;
  });
});

const clock = (): number => 0;
const ada = { id: "ada", name: "Ada" };
/** A board of today, as it's stored. */
function today(): Start {
  const room = new Room(undefined, clock);
  const inside = [{ name: "Name", kind: "text", words: "Soup", example: true }] as const;
  const box = { name: "Home", kind: "screen", wide: 390, high: 844, inside } as const;
  room.take({ id: "a1", page: "a", at: 0, changes: [{ do: "add", box }] }, ada);
  return room.start();
}

it("opens what it has written itself, and so does this version", () => {
  const room = new Older({ n: 3, text: "Home: screen, 390 x 844\n", beside: {} }, clock);
  room.take({ id: "a1", page: "a", at: 3, changes: [{ do: "add", box: { name: "Part" } }] }, ada);
  const start = room.start();
  expect(start.words).toBe(KNOWS - 1);
  expect(new Older(start, clock).start().text).toBe(start.text);
  const now = new Room(start, clock);
  expect([now.start().text, now.start().words]).toEqual([start.text, KNOWS]);
});

it("leaves a board of today as it's stored, and can say why", () => {
  let row = today();
  const before = JSON.stringify(row);
  let why: unknown;
  // What a server does with each board that somebody opens.
  try {
    const room = new Older(row, clock);
    room.take({ id: "b1", page: "b", at: row.n, changes: [{ do: "remove", box: "Home" }] }, ada);
    row = room.start();
  } catch (error) {
    why = error;
  }
  expect(JSON.stringify(row)).toBe(before);
  expect(why).toMatchObject({ isNewer: true, name: "NewerBoard" });
});

it("tells what it has left out when nobody has said that the board is newer, and keeps it", () => {
  const { words: _words, ...row } = today();
  const room = new Older(row, clock);
  expect(room.start().text).toContain('Name: text "Soup"\n');
  expect(room.wrong).toEqual([{ line: 2, what: expect.stringContaining("example") }]);
  // Once a newer server is back, somebody can still put it right.
  const { original } = new Room(room.start(), clock).start();
  expect(original).toEqual({ text: row.text, beside: row.beside });
});
