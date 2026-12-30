// What watches a page while somebody develops it. An app hands it to the player, and leaves it out of what
// it ships. It says what is wrong, where, and what to do instead: each thing once. It never throws,
// because a fault in the data may cost a word, but never the page.
import { wrongWords } from "#bones/resolve";
import { isAway } from "#engine/beside";
import { whyBlank } from "#engine/blank";
import { faceOf } from "#engine/face";
import { handsOf, isMarked, type Part, type rowsOf } from "#engine/given";
import type { List } from "#engine/list";
import { whyNameless } from "#engine/nameless";
import { coveredBy, madeOf, oddIn } from "#engine/odd";
import type { Cell, Cells } from "#engine/page";
import { type OwnSketch, sketchOf } from "#engine/sketch";

declare const watching: unique symbol;
/** What `watch` gives, for `play`. Nobody else can write one. So it can look at more one day, and no app has to change. */
export interface Checks {
  readonly [watching]: true;
}
/** The same as a player knows it. */
export interface Watcher extends Checks {
  /** The page or a row has taken its values. */
  readonly part: (part: Part) => void;
  /** A list has taken its items. */
  readonly list: (list: List) => void;
  /**
   * The page was drawn, with this behind it. `placeOf` says where the browser has a box: left, top, width and height.
   */
  readonly picture: (
    page: Part,
    placeOf: (at: number) => readonly number[],
    behind?: OwnSketch | undefined,
  ) => void;
  /** A picture that code gave isn't to be seen, and this is why. */
  readonly noPicture: (part: Part, at: number, why: NoPicture) => void;
  /** Something is wrong with the whole page, and only its player knows that. */
  readonly page: (page: Part, what: string) => void;
}
/** Its box is too large for one. Or the server of the picture doesn't let a page draw it. */
type NoPicture = "large" | "closed";
/** What a list showed the last time. */
interface Seen {
  readonly values: ReadonlyMap<Part, unknown>;
  /** How many times one after the other all of its rows ran for nothing. */
  readonly wasted: number;
}

type Say = (list: Cells, cell: Cell, what: string, about?: string) => void;
/** Each thing once, with the address of its box. `about` is what it's about, when the sentence has a number that can change. */
function onceWith(say: (what: string) => void): Say {
  const said = new Set<string>();
  return (list, cell, what, about = what) => {
    const path = pathOf(list, cell);
    if (!said.has(`${path}: ${about}`)) {
      said.add(`${path}: ${about}`);
      say(`${path}: ${what}`);
    }
  };
}
function numbersIn(once: Say, list: Cells, cell: Cell, sketch: OwnSketch | undefined): void {
  for (const [about, what] of sketch ? oddIn(sketch) : []) {
    once(list, cell, what, about);
  }
}

/** `say` gets one sentence at a time. */
export function watcher(say: (what: string) => void): Watcher {
  const once = onceWith(say);
  const lists = new WeakMap<List, Seen>();
  let turn = 0;
  return {
    part: (part) => {
      const { list, given, isThere, words } = part;
      for (const cell of list.cells) {
        const { at, box, isDialog, isMenu, rows } = cell;
        const wrong = isThere[at] ? wrongWords(box, words[at]) : undefined;
        const why = whyBlank(part, cell) ?? wrong ?? whyNameless(part, cell);
        if (why !== undefined) {
          once(list, cell, why);
        }
        const canClose = rows !== undefined || handsOf(given[at]).onClose !== undefined;
        if (isThere[at] && (isDialog || isMenu) && !canClose) {
          once(list, cell, `${NO_CLOSE} this ${isDialog ? "dialog" : "menu"}`);
        }
        if (isThere[at] && faceOf(part, cell)?.isLarge) {
          once(list, cell, NO_PICTURE.large);
        }
        numbersIn(once, list, cell, sketchOf(part, cell));
      }
    },
    list: (list) => {
      const { rows, cells } = list;
      const [first] = cells.cells;
      if (!first) {
        return;
      }
      const { values, wasted } = lists.get(list) ?? { values: new Map(), wasted: 0 };
      const isWaste = rows.length > FEW && rows.every((row) => ranForNothing(row, values));
      const now = isWaste ? wasted + 1 : 0;
      lists.set(list, { values: new Map(rows.map((row) => [row, row.values])), wasted: now });
      // Once can be right, for instance when a server sent everything again.
      if (now === 2) {
        once(
          cells,
          first,
          `all ${rows.length} rows ran again, and none of them changed. ${AS_IT_IS}`,
        );
      }
      const row = rows[turn++ % Math.max(1, rows.length)];
      if (row && !isSame(freshOf(list, row), row.values)) {
        once(
          cells,
          first,
          `row ${row.number + 1} would look different by now, but its item is the same. ${ONLY}`,
        );
      }
    },
    picture: (page, placeOf, behind) => {
      const { list, isThere } = page;
      numbersIn(once, list, list.cells[0] as Cell, behind);
      for (const own of coveredBy(page, behind)) {
        once(list, own, COVERS);
      }
      const cell = list.cells[turn++ % list.cells.length];
      // An open menu whose button nobody sees can be anywhere, because nobody sees that either.
      if (!cell || cell.rows || !isThere[cell.at] || isAway(page, cell.at)) {
        return;
      }
      const off = offIn(page, cell.at, placeOf);
      if (off > 1) {
        const far = `${off.toFixed(1)} pixels apart`;
        once(list, cell, `the browser and our layout are ${far}. ${SHEETS}`);
      }
    },
    noPicture: ({ list }, at, why) => once(list, list.cells[at] as Cell, NO_PICTURE[why]),
    page: ({ list }, what) => once(list, list.cells[0] as Cell, what),
  } as Watcher;
}
const NO_PICTURE: Readonly<Record<NoPicture, string>> = {
  large:
    "one only sees the letter of this picture, because its box is more than 256 pixels wide or high",
  closed:
    "one only sees the letter of this picture, because its server doesn't let another page draw it. It has to send `Access-Control-Allow-Origin`",
};
/** So far a box is from where the browser has it. */
function offIn(
  { x, y, w, h }: Part,
  at: number,
  placeOf: (at: number) => readonly number[],
): number {
  const ours = [x[at], y[at], w[at], h[at]];
  return Math.max(...placeOf(at).map((size, k) => Math.abs(size - (ours[k] ?? 0))));
}
const COVERS =
  "it has a fill or an edge, and lies over what is behind the page. So nobody sees that there, and no hand gets to it. A look can give it neither: `fill: 0` and `edge: 0`";
const NO_CLOSE = "without `onClose`, neither Escape nor a press beside it closes";
const AS_IT_IS =
  "Hand each() the items as they are. What the rows share with the page is its third value.";
const ONLY =
  "A row may only show its item and the third value of each(). And an item gets replaced, never changed.";
const SHEETS =
  "Does a style sheet of the app reach into the page? In a shadow root, the page is safe from that.";
/** Of so few rows, all may well change at once. */
const FEW = 3;

/** The address of a box in its drawing. */
function pathOf(list: Cells, { within, box, needed }: Cell): string {
  const around = list.cells[within];
  return needed?.entry.path ?? (around ? `${pathOf(list, around)}.${box.name}` : box.name);
}
function ranForNothing(row: Part, before: ReadonlyMap<Part, unknown>): boolean {
  const values = before.get(row);
  return before.has(row) && values !== row.values && isSame(values, row.values);
}
function freshOf(list: List, row: Part): unknown {
  try {
    return list.valuesOf(row);
  } catch {
    // The player has told about that already.
    return row.values;
  }
}
/**
 * Whether two values of `fill` show the same. Functions aren't compared: a new one is fine, because a
 * press always takes the newest.
 */
function isSame(one: unknown, other: unknown): boolean {
  if (Object.is(one, other) || (typeof one === "function" && typeof other === "function")) {
    return true;
  }
  if (typeof one !== "object" || typeof other !== "object" || one === null || other === null) {
    return false;
  }
  // Words of which some stand out say all about themselves in their HTML.
  if (isMarked(one) && isMarked(other)) {
    return one.html === other.html;
  }
  // What code draws by itself is the same when it's made of the same. All else in there only comes from that.
  if ("kit" in one && "kit" in other) {
    return isSame(madeOf(one as unknown as OwnSketch), madeOf(other as unknown as OwnSketch));
  }
  if (isRows(one) && isRows(other)) {
    return isSameList(one, other);
  }
  const [a, b] = [Object.entries(one), new Map(Object.entries(other))];
  return a.length === b.size && a.every(([key, value]) => isSame(value, b.get(key)));
}
type Rows = NonNullable<ReturnType<typeof rowsOf>>;
const isRows = (one: object): one is Rows => "items" in one && "row" in one;
/**
 * What `each` gave. An item can be anything, so nobody looks into it. But a list in a row can have new ones that show the same, such as
 * the columns of a table. So for those, what counts is what one sees of them.
 */
function isSameList(one: Rows, other: Rows): boolean {
  const [items, others] = [one.items, other.items];
  if (!Array.isArray(items) || !Array.isArray(others)) {
    return items === others;
  }
  const seenOf = ({ row, shared }: Rows, item: unknown): unknown =>
    row(item as never, shared as never);
  const isIt = (item: unknown, at: number): boolean =>
    Object.is(item, others[at]) && Object.is(one.shared, other.shared);
  return (
    items.length === others.length &&
    items.every(
      (item: unknown, at) => isIt(item, at) || isSame(seenOf(one, item), seenOf(other, others[at])),
    )
  );
}
