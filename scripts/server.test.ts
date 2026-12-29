// Two servers at one stored board, as with each deploy: one still has it open, and a newer one opens it. Both do what docs/server.md
// says, and to the letter: this runs the code of that page.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { expect, it } from "vitest";
import * as board from "#board/index";
import type { Answer, Sent, Start, Who } from "#board/index";
import { clone } from "#board/shaky";
import { KNOWS } from "#board/stored";
import { codeOn } from "./examples";

const ada: Who = { id: "ada", name: "Ada" };
const strokeOf = (id: string, name: string): Sent => ({
  ...{
    id,
    page: "a",
    at: 0,
    changes: [{ do: "add", into: "Home", box: { name, kind: "button" } }],
  },
});

/** The next version: it makes a slider of `Volume`, which this one doesn't know yet, and says so with a higher number. */
const NEXT = {
  ...board,
  isNewer: ({ words = 0 }: Pick<Start, "words">) => words > KNOWS + 1,
  Room: class extends board.Room {
    constructor(start: Start, clock: () => number) {
      super({ ...start, text: start.text.replace(": slider", ": button"), words: KNOWS }, clock);
    }
    override start(): Start {
      const { text, ...start } = super.start();
      return { ...start, text: text.replace("Volume: button", "Volume: slider"), words: KNOWS + 1 };
    }
  },
};

interface Server {
  readonly open: (start: Start) => void;
  readonly store: () => Promise<void>;
  readonly onStroke: (sent: Sent, who: Who) => Answer;
}
/** A server with this version of the package. `told` is what all of its pages hear. */
function serverWith(version: object, database: object): Server & { readonly told: unknown[] } {
  const [, room = "", versions = ""] = codeOn(readFileSync("docs/server.md", "utf8"));
  // The first part has a board that is always open.
  const both = room.replace("const room = new Room(kept, Date.now);\n", "") + versions;
  const { code } = transformSync(both.replaceAll(/^import [^;]+;\n/gm, ""), { loader: "ts" });
  const told: unknown[] = [];
  const everybody = [{ tell: (_: string, item: unknown) => told.push(clone(item)) }];
  const known = { ...version, database, everybody, console, Date };
  return { ...(runInNewContext(`${code}; ({ open, store, onStroke })`, known) as Server), told };
}
/** What is stored of one board. */
function shelf() {
  let there = JSON.stringify({ n: 0, text: "Home: screen\n", beside: {} });
  return {
    read: () => JSON.parse(there) as Start,
    database: {
      transaction: (run: (one: object) => Promise<void>) =>
        run({
          read: () => Promise.resolve(JSON.parse(there)),
          write: (start: Start) => Promise.resolve((there = JSON.stringify(start))),
        }),
    },
  };
}

it("stores what somebody has drawn, and the next server goes on with it", async () => {
  const { database, read } = shelf();
  const [first, second] = [serverWith(board, database), serverWith(board, database)];
  first.open(read());
  expect(first.onStroke(strokeOf("a1", "Save"), ada)).toEqual({ n: 1, wrong: [] });
  await first.store();
  second.open(read());
  second.onStroke(strokeOf("a2", "Keep"), ada);
  await second.store();
  expect(read()).toMatchObject({ n: 2, text: "Home: screen\n  Save: button\n  Keep: button\n" });
});

it("stores nothing over a board that a newer server has stored meanwhile, and says so to all pages", async () => {
  const { database, read } = shelf();
  const [old, next] = [serverWith(board, database), serverWith(NEXT, database)];
  old.open(read());
  next.open(read());
  next.onStroke(strokeOf("a1", "Volume"), ada);
  await next.store();
  const stored = read();
  expect(stored.text).toContain("Volume: slider");
  old.onStroke(strokeOf("a2", "Save"), ada);
  await old.store();
  expect(read()).toEqual(stored);
  expect(old.told.at(-1)).toEqual({ isNewer: true });
  // Then `send` rejects, so a page keeps what it has drawn.
  expect(() => old.onStroke(strokeOf("a3", "Keep"), ada)).toThrow();
  // It's the same for one that only starts now.
  const late = serverWith(board, database);
  late.open(read());
  await late.store();
  expect(late.told).toEqual([{ isNewer: true }, { isNewer: true }]);
  expect(read()).toEqual(stored);
});
