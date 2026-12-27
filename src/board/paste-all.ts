// Several pages that somebody pastes come as they lay before: each as far from the others, with the sentences that stood
// beside them. A chat only knows their rows, and that's how they come from there.
import { wordsCalled } from "#board/at-once";
import { type Spread, spreadIn } from "#board/clip-all";
import { tellBoard } from "#board/lines";
import type { Drawn, Target } from "#board/paste";
import { byBoxes, byOwn, type Lay, type Now } from "#board/paste-boxes";
import { settled } from "#board/paste-places";
import { type Point, spanOf } from "#board/rect";
import { type Lies, type Size, wordsSize } from "#board/rows";
import type { Lying } from "#board/several";
import type { Tree } from "#bones/tree";

export { byBoxes, byOwn };

/**
 * What `clipAll` has written comes back. On another board, not everything is there that these pages repeat, but all of it is
 * in the drawing that a chat gets. Nothing comes back when `own` is another text.
 */
export function pastedAll(
  lies: Lies,
  own: string,
  drawing: string,
  target: Target,
  newId: () => string,
): Drawn | undefined {
  const spread = spreadIn(own);
  if (!spread) {
    return undefined;
  }
  const lay: Lay = (now) => asBefore(lies, now, spread, target.at, newId);
  if (spread.rest === "") {
    const { tree } = lies;
    return { changes: [], ...lay({ after: tree, called: new Map(), drawn: tree }) };
  }
  const made = byOwn(lies, spread.rest, target, lay) ?? byBoxes(lies, drawing, true, target, lay);
  return made && "changes" in made ? made : undefined;
}
/** How the pages of a text lie that a chat has got of a board. Nothing comes back when it doesn't say that. */
export function layOf(lies: Lies, text: string, at: Point, newId: () => string): Lay | undefined {
  const rows = rowsIn(text);
  return rows.length === 0
    ? undefined
    : (now) => {
        const sizeOf = (page: string): Size => lies.sizeOf(now.called.get(page) ?? page, now.after);
        return asBefore(lies, now, spreadOf(rows, now.drawn, sizeOf), at, newId);
      };
}

/** Puts them as near to this point as there is room for all of them. None of them lies on anything. */
function asBefore(
  lies: Lies,
  { after, called }: Now,
  { at: places, words }: Spread,
  at: Point,
  newId: () => string,
): ReturnType<Lay> {
  const pages = [...called].flatMap(([name, path]): readonly Lying[] => {
    const [x, y] = places[name] ?? [0, 0];
    return path.includes(".") ? [] : [{ name: path, x, y, ...lies.sizeOf(path, after) }];
  });
  const said = words.map(({ says, at: [x, y] }) => {
    const id = newId();
    return { id, says, rect: { name: wordsCalled(id), x, y, ...wordsSize(says), isWords: true } };
  });
  const all: readonly Lying[] = [...pages, ...said.map(({ rect }) => rect)];
  const { wide, high } = spanOf(all);
  const { others, laid } = settled(
    lies,
    all.map((one) => ({ ...one, x: one.x + at[0] - wide / 2, y: one.y + at[1] - high / 2 })),
  );
  const spots = new Map(laid.map(({ name, x, y }) => [name, [x, y] as const]));
  const spotOf = (name: string): Point => spots.get(name) ?? at;
  return {
    beside: {
      ...(pages.length > 0 && {
        places: { ...others, ...Object.fromEntries(pages.map(({ name }) => [name, spotOf(name)])) },
      }),
      ...(said.length > 0 && {
        notes: said.map(({ id, says, rect }) => ({ id, says, at: spotOf(rect.name) })),
      }),
    },
    takes: all.map(({ name }) => name),
  };
}

const ROWS = "Its rows, from top to bottom:";
/** The rows of a board, when the text is what a chat gets of it. */
function rowsIn(text: string): readonly string[] {
  const lines = text.split("\n").map((line) => line.trim());
  const first = lines.indexOf(ROWS) + 1;
  const rows = first === 0 ? [] : lines.slice(first).join("\n").trimStart().split("\n");
  const end = rows.indexOf("");
  return end === -1 ? rows : rows.slice(0, end);
}
/** How these pages lie in such rows. `drawn` is what the text itself draws. */
function spreadOf(rows: readonly string[], drawn: Tree, sizeOf: Lies["sizeOf"]): Spread {
  let count = 0;
  const lines = rows.map((row) => (row.startsWith('"') ? `line up ${row}` : `line up: ${row}`));
  const { beside } = tellBoard(
    { tree: drawn, places: new Map(), notes: [], sizeOf },
    lines.join("\n"),
    () => `${(count += 1)}`,
  );
  const places = Object.entries(beside.places ?? {});
  return {
    at: Object.fromEntries(places.flatMap(([name, at]) => (at ? [[name, at]] : []))),
    words: (beside.notes ?? []).flatMap(({ says, at }) =>
      says !== null && at ? [{ says, at }] : [],
    ),
  };
}
