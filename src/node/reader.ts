// Reads an address by a line of the two lists (lists.ts), as Cloudflare does: `/dish/:a` fits "/dish/7", and `/files/*` all below it.

/** No site is called that. It's only there because a browser's address needs one. */
export const SITE = "http://app.invalid";
/** What an address has in the place of each word of a line. */
export type Words = ReadonlyMap<string, string>;
export type Reader = (path: string) => Words | undefined;

/** A `:name` is a piece of one part of an address, and `*` is all of the rest. That one is called `splat`. */
const WORD = /(:[A-Za-z]\w*|\*)/;
const ALL = "*";
export const hasWord = (line: string): boolean => WORD.test(line);
/** A text with these words in the place of their names. */
export const filled = (text: string, words: Words): string =>
  text.replaceAll(/:([A-Za-z]\w*)/g, (all, name: string) => words.get(name) ?? all);

/** Here, it doesn't fit. */
const NO = -1;
const isIt = (end: number | undefined): end is number => end !== undefined && end !== NO;
/** For each place in an address: where this piece ends when it begins there, so that all `after` it fits as well. */
function endsOf(piece: string, isWord: boolean, path: string, after: Int32Array): Int32Array {
  const own = new Int32Array(path.length + 1).fill(NO);
  const fits = (end: number): number => (isIt(after[end]) ? end : NO);
  const wordAt = (at: number): number => {
    const isOver = piece !== ALL && (at === path.length || path[at] === "/");
    const further = own[at + 1];
    if (isOver) {
      return NO;
    }
    return isIt(further) ? further : fits(piece === ALL ? at : at + 1);
  };
  const textAt = (at: number): number =>
    path.startsWith(piece, at) ? fits(at + piece.length) : NO;
  for (let at = path.length; at >= 0; at -= 1) {
    own[at] = isWord ? wordAt(at) : textAt(at);
  }
  return own;
}
/**
 * A `:name` has at least one letter, a `*` can also be nothing, and each takes as much as it can. This goes through an address once for each
 * piece of the line, from the end. A regular expression would try all ways to cut the address instead. So with a line such as
 * `/:year-:month-:day`, anybody could send one that keeps a server busy for minutes.
 */
export function readerOf(line: string): Reader {
  // Every other one of these is a word.
  const pieces = new URL(SITE + line).pathname.split(WORD);
  return (path) => {
    if (!path.startsWith(pieces[0] ?? "")) {
      return undefined;
    }
    const end = new Int32Array(path.length + 1).fill(NO);
    end[path.length] = path.length;
    const ends = pieces.reduceRight<readonly Int32Array[]>(
      (all, piece, k) => [endsOf(piece, k % 2 === 1, path, all[0] ?? end), ...all],
      [],
    );
    const words = new Map<string, string>();
    let at = 0;
    for (const [k, piece] of pieces.entries()) {
      const next = ends[k]?.[at];
      if (!isIt(next)) {
        return undefined;
      }
      if (k % 2 === 1) {
        words.set(piece === ALL ? "splat" : piece.slice(1), path.slice(at, next));
      }
      at = next;
    }
    return words;
  };
}
