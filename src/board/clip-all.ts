// Several at once go out of a board as one text. A chat gets pages as "Copy for an agent" gives it the whole board, and
// another board also how they lie to each other. What comes back is in `paste-all.ts`.
import { idIn } from "#board/at-once";
import { alone, clipHere } from "#board/clip";
import { forAgent } from "#board/for-agent";
import { type Point, spanOf } from "#board/rect";
import type { Lies } from "#board/rows";
import type { Lying, On } from "#board/several";
import { tiedAmong } from "#board/ties";
import { entryAt } from "#bones/address";
import { writeText } from "#bones/text";
import { entries } from "#bones/tree";

/** What goes on the clipboard: for everybody, and as it stands on this board. */
export interface Clip {
  readonly plain: string;
  readonly own?: string;
}
/** How several lie to each other, from the corner of all of them on. */
export interface Spread {
  /** The pages, by the names that they have in the text. */
  readonly at: Readonly<Record<string, Point>>;
  readonly words: readonly { readonly says: string; readonly at: Point }[];
}
/** How such a text begins, and then it goes on as JSON. No box is called so, because no name has quotes in it. */
const [LEAD, BEGINS] = ["several ", 'several {"at":'];

/** `all` says where one sees each page and sentence. With `isCut`, the arrows that lead to the boxes come along, too. */
export function clipAll(
  { shown: board, notes }: On,
  all: readonly Lying[],
  names: readonly string[],
  sizeOf: Lies["sizeOf"],
  isCut = false,
): Clip {
  const shown = tiedAmong(board, names);
  // They come in the order of the drawing, whatever order somebody has selected them in.
  const paths = entries(shown).flatMap(({ path }) => (names.includes(path) ? [path] : []));
  const tree = alone(shown, paths);
  if (paths.some((path) => path.includes("."))) {
    return { plain: writeText(tree), own: clipHere(shown, paths, isCut) };
  }
  const own = all.filter(({ name }) => names.includes(name));
  const said = own
    .filter((one) => one.isWords)
    .sort((one, two) => one.y - two.y || one.x - two.x)
    .flatMap(({ name, x, y }) => {
      const note = notes.get(idIn(name));
      return note ? [{ ...note, at: [x, y] as const }] : [];
    });
  const corner = spanOf(own);
  const from = ([x, y]: Point): Point => [Math.round(x - corner.x), Math.round(y - corner.y)];
  const places = new Map(own.map(({ name, x, y }) => [name, [x, y] as const]));
  const spread: Spread = {
    at: Object.fromEntries(paths.map((path) => [path, from(places.get(path) ?? [0, 0])])),
    words: said.map(({ says, at }) => ({ says, at: from(at) })),
  };
  const isHere = ({ on = "" }: { readonly on?: string }): boolean =>
    entryAt(tree, on) !== undefined;
  const beside = [...said, ...[...notes.values()].filter(isHere)];
  return {
    plain:
      paths.length > 0
        ? forAgent({ tree, places, notes: beside, sizeOf })
        : said.map(({ says }) => says).join("\n\n"),
    own: `${LEAD}${JSON.stringify(spread)}\n${clipHere(shown, paths, isCut)}`,
  };
}

/** What `clipAll` has written about their places, and the text behind that. */
export function spreadIn(own: string): (Spread & { readonly rest: string }) | undefined {
  const end = own.indexOf("\n");
  if (!own.startsWith(BEGINS) || end === -1) {
    return undefined;
  }
  try {
    const { at, words } = JSON.parse(own.slice(LEAD.length, end)) as Partial<Spread>;
    // Anybody can put anything on a clipboard.
    const isRight =
      Object.values(at ?? {}).every(isPoint) &&
      Array.isArray(words) &&
      words.every((one) => typeof one?.says === "string" && one.says !== "" && isPoint(one.at));
    return isRight && at && words ? { at, words, rest: own.slice(end + 1) } : undefined;
  } catch {
    return undefined;
  }
}
const isPoint = (at: unknown): at is Point =>
  Array.isArray(at) && at.length === 2 && at.every((one) => Number.isInteger(one));
