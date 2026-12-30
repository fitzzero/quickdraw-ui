// What a layout can't find out by itself, because only a device knows it: how big words are, how wide a scroll bar is, and how far
// somebody has scrolled.
import type { Columns, Measured } from "#engine/columns";
import type { Part } from "#engine/given";
import type { Cells } from "#engine/page";

/** What layout can't know by itself. On the web the twin answers, on iOS CoreText. */
export interface Ruler {
  /** How wide the words of a box are in one piece. */
  readonly wide: (part: Part, at: number) => number;
  /** How many lines they take in this width. */
  readonly lines: (part: Part, at: number, wide: number) => number;
  /** How wide the longest word among them is. Without it, no column gets narrower than all of them in one line. */
  readonly word?: (part: Part, at: number) => number;
  /**
   * What stands in the columns of a table. In a long list, all rows count that have ever been there. So a column never gets
   * narrower while somebody scrolls. Without it, the rows that are there now say it themselves.
   */
  readonly columns?: (part: Part, at: number) => Measured | undefined;
  /** How many lines stand in a field that grows. Without it, nobody has written anything yet. */
  readonly typed?: (part: Part, at: number) => number;
  /** The rows of a list. Of a long one only how many it has, because each of them has its place already. */
  readonly rows: (part: Part, at: number) => readonly Part[] | number;
  /** How wide a scroll bar is. It takes no room on phones and Macs, and some on Windows and Linux. */
  readonly bar: () => number;
  /** How far a box is scrolled. Without it, nothing is. */
  readonly scrolled?: (part: Part, at: number) => number;
  /**
   * Whether something is to be seen, also when nobody sees the box that it stands at. Somebody types in it, for instance: a
   * phone makes the page smaller for its keyboard, and without the field, that would go again.
   */
  readonly stays?: (part: Part, at: number) => boolean;
  /**
   * What was found out about rows before. With this, only those are laid out again in which something has changed. It
   * belongs to the ruler, because other letters make all of them other ones.
   */
  readonly known?: WeakMap<Part, Known>;
}
/** A row as it was laid out last. */
export interface Known {
  readonly list: Cells;
  readonly changes: number;
  /** How wide it is by itself, if anybody had to know. */
  readonly natural: number | undefined;
  readonly wide: number;
  /** How high it is by itself in that width, and how high it got. */
  readonly needed: number;
  readonly high: number;
  readonly isSet: boolean;
  /** For one in a table: the columns that it stands in. */
  readonly columns: Columns | undefined;
}
