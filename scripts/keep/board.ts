// What stands in the files of kept/, and what a board means there: in plain data, so it says the same in every version.
import type { Entry, Facts, Tree } from "#bones/tree";
import type { Sent, Start, Who } from "#board/wire";

export interface Kept {
  /** What a server has stored. */
  readonly start: Start;
  /** What the same version has read there: all that is known about each box, by its address. */
  readonly boxes: Readonly<Record<string, Facts>>;
  readonly arrows: Tree["arrows"];
  /** On which box a pin of a thread was at stroke `n`, and where `follow` says that it is now. */
  readonly pins: readonly { readonly on: string; readonly n: number; readonly now: unknown }[];
  /** All that pages have sent to get there, from an empty board on. */
  readonly strokes: readonly { readonly by: Who; readonly sent: Sent }[];
}

export const EMPTY: Start = { n: 0, text: "", beside: {} };

/** What the boxes of a drawing are called and what is in them, their addresses say. */
export const meaningOf = (
  entries: readonly Pick<Entry, "path" | "box">[],
): Readonly<Record<string, Facts>> =>
  Object.fromEntries(
    entries.map(({ path, box: { name: _name, inside: _inside, ...facts } }) => [path, facts]),
  );
