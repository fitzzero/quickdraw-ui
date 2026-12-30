// For tests only: a page that is laid out without any browser. Every letter is 8 pixels wide.
import type { Tree } from "#bones/tree";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { layOut, type Room, type Ruler } from "#engine/layout";
import { type Cell, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { sample } from "#twin/sample";

const LETTER = 8;
/** As wide as on Windows, so nobody forgets it. */
const BAR = 10;

export interface Fixture {
  readonly part: Part;
  readonly rowsAt: (part: Part, at: number) => readonly Part[];
  readonly find: (name: string, part?: Part) => Cell;
  /** Left, top, width and height of a box, by its name. */
  readonly place: (name: string, part?: Part) => readonly number[];
  readonly ruler: Ruler;
}
/** A skin without room or edges, so that a test can count in its head. */
export const BARE: Skin = {
  name: "Bare",
  words: { font: "none", size: 10, weight: 400, line: 20 },
  paper: {
    ...{ ground: 1, shade: 2, ink: 3, hint: 4, ring: 5, mark: 6, names: 7 },
    depths: [0],
  },
  kinds: {},
};

interface Fixed {
  readonly skin?: Skin;
  readonly values?: unknown;
  /** How far a box is scrolled, by its name. Whoever changes that lays out again what goes along. */
  readonly scrolled?: Readonly<Record<string, number>>;
  /** Somebody types in the boxes with these names. */
  readonly cursors?: ReadonlySet<string>;
  /** How many lines stand in a field, by its name. */
  readonly typed?: Readonly<Record<string, number>>;
}
export function layPage(tree: Tree, screen: string, room: Room, fixed: Fixed = {}): Fixture {
  const { skin = BARE, values = sample(tree, screen), scrolled = {}, typed = {} } = fixed;
  const { cursors = new Set() } = fixed;
  const lists = new Map<Part, Map<number, readonly Part[]>>();
  const open = (part: Part, given: unknown): Part => {
    take(part, given);
    const rows = new Map<number, readonly Part[]>();
    for (const cell of part.list.cells) {
      const { items, row, shared } = rowsOf(part, cell) ?? {};
      const { rows: list } = cell;
      if (list && items && row && part.isThere[cell.at]) {
        const made = items.map((item) => open(newPart(list), row(item as never, shared as never)));
        rows.set(cell.at, made);
      }
    }
    lists.set(part, rows);
    return part;
  };
  const part = open(newPart(prepare(tree, screen, skin)), values);
  const rowsAt = (one: Part, at: number): readonly Part[] => lists.get(one)?.get(at) ?? [];
  const wide = (words = ""): number => words.length * LETTER;
  const ruler: Ruler = {
    wide: (one, at) => wide(one.words[at]),
    lines: (one, at, most) => Math.max(1, Math.ceil(wide(one.words[at]) / Math.max(1, most))),
    word: (one, at) => Math.max(...(one.words[at] ?? "").split(" ").map(wide)),
    rows: rowsAt,
    bar: () => BAR,
    typed: (one, at) => typed[one.list.cells[at]?.box.name ?? ""] ?? 0,
    scrolled: (one, at) => scrolled[one.list.cells[at]?.box.name ?? ""] ?? 0,
    stays: (one, at) => cursors.has(one.list.cells[at]?.box.name ?? ""),
  };
  layOut(part, ruler, room);
  const find = (name: string, one = part): Cell =>
    one.list.cells.find(({ box }) => box.name === name) as Cell;
  return {
    ...{ part, rowsAt, find, ruler },
    place: (name, one = part) => {
      const { at } = find(name, one);
      return [one.x, one.y, one.w, one.h].map((list) => list[at] ?? Number.NaN);
    },
  };
}
