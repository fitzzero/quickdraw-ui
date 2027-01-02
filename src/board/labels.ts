// What stands at the edge of a box: its name at the left, and at the right the states that it can show. How large all of
// that is, and where. One reads it, and a hand takes the box by its name, or presses a state. So the pen and the hand ask
// the same functions.
import { type Box, type Kind, looksLikeField } from "#bones/tree";
import { nameOf } from "#bones/words";
import type { Line } from "#board/letters";
import { statesAt } from "#board/shown";
import { type Given, hasState, type Turned } from "#board/states";
import type { Part } from "#engine/given";
import { type Cell, isLifted, isRolling } from "#engine/page";
import type { Rect } from "#engine/shape";
import type { Letters } from "#skin/skin";

// The same goes for how large a box is from the side when one sees nothing of it but words. And whoever writes those asks where lines end.
export type { BoardRuler, Line } from "#board/letters";
export { slabFor } from "#board/stands-out";

export interface Label {
  readonly words: string;
  readonly letters: Letters;
  /** Where its words begin, with a bit of room around them. */
  readonly rect: Rect;
}
/** What it takes to know that. */
export interface Lettering {
  readonly letters: Letters;
  readonly zoom: number;
  readonly wideOf: (words: string, letters: Letters) => number;
  /** A box in somebody's hand is drawn like a page, but it still shows its name. */
  readonly isHeld?: boolean;
}
/** Smaller than this on the screen, nobody can read it. */
const LEAST = 7;
/** From afar, a name grows until it's as large as this on the screen, if its box has room for that. */
const GOOD = 10.5;
/** The room around it. */
export const ROOM = 4;
/** So far below an edge it stands, when that lies at the edge of what is around the box. */
const UNDER = 2;
/** What people read for a kind: "Switch", and not "toggle". Without one, it's a box. */
export function wordFor(kind: Kind | undefined): string {
  const word = kind === undefined ? "box" : nameOf(kind);
  return word.charAt(0).toUpperCase() + word.slice(1);
}
/** Names that the board gives, whatever a box is. */
const GIVEN = /^(Box|Page|Top|Bottom|Left|Right|Row|Column)$/;
/** Where a name is taken, the board puts a number behind it. */
export const withoutNumber = (name: string): string => name.replace(/ \d+$/, "");
/**
 * Whether nobody has chosen the name of this box. Then it only says what the box is, such as "Button 2". A plain
 * box called "Files" got that from somebody, because the board calls only files so.
 */
export function isGiven({ name, kind }: Pick<Box, "name" | "kind">): boolean {
  const word = withoutNumber(name);
  return GIVEN.test(word) || word === wordFor(kind);
}
/** From further away than this, one only sees names that somebody has chosen, and no states. */
export const FAR = 0.45;

/** Nothing comes back for a box that shows no name right now. That of a page stands above it. */
export function labelOf(part: Part, cell: Cell, lettering: Lettering): Label | undefined {
  const { named, at, up, box } = cell;
  const { letters, zoom, isHeld } = lettering;
  const isShown = named && part.isThere[at] && (up >= 0 || isHeld);
  if (!isShown || (zoom < FAR && isGiven(box))) {
    return undefined;
  }
  const seen = rectAt(part, at);
  // On its edge, it can't grow, or it would lie over what is in the box.
  const sizes =
    named === "middle" ? [Math.max(letters.size, GOOD / zoom), letters.size] : [letters.size];
  for (const size of sizes) {
    const own = { ...letters, size, line: (letters.line * size) / letters.size };
    const needed = { wide: lettering.wideOf(box.name, own) + ROOM * 2, high: own.line };
    if (size * zoom >= LEAST && hasRoom(named, seen, needed)) {
      return {
        words: box.name,
        letters: own,
        rect: { ...needed, ...cornerOf(named, seen, needed) },
      };
    }
  }
  return undefined;
}

// --- the states of a box

/** One of the small words for them. */
export interface Word {
  readonly words: string;
  /** Where it begins, and how much room it has. */
  readonly rect: Rect;
  /** It's the state that the box shows. So it's filled like whatever one has selected, and the others are as pale as names. */
  readonly isOn: boolean;
  /** What a press on it shows. Without that, one can only read it. */
  readonly turn?: Turn;
}
export type Turn = Omit<Turned, "path">;
type Says = Pick<Word, "words" | "turn"> & { readonly isOn?: boolean };
/**
 * All of them: "filled", "loading" and "empty". Where there's no room for that, it's the one that the box shows, and how
 * many there are: "filled" and "1/3", or only "1/3". A press on that shows the next one.
 */
export function waysToSay(given: Given): readonly (readonly Says[])[] {
  const { is, states, canBeNone, isAgain } = given;
  const at = is === undefined ? -1 : states.indexOf(is);
  const press = (to: string | undefined): Pick<Says, "turn"> =>
    isAgain ? {} : { turn: { to, ...(is !== undefined && to === is && { isShown: true }) } };
  // Another press on the same one shows what is always there, and nothing else.
  const all = states.map(
    (one, k): Says => ({
      ...{ words: one, isOn: hasState(given, one) },
      ...press(k === at && canBeNone ? undefined : one),
    }),
  );
  if (states.length < 2) {
    return [all];
  }
  const next = press(states[at + 1] ?? (canBeNone ? undefined : states[0]));
  const count = { words: is === undefined ? `${states.length}` : `${at + 1}/${states.length}` };
  const short =
    is === undefined
      ? [{ words: `${states.length} states`, ...next }]
      : [
          { words: is, isOn: true, ...next },
          { ...count, ...next },
        ];
  return [all, short, [{ ...count, isOn: is !== undefined, ...next }]];
}
/** One after another from here on, in a line that is so high, and always as far apart. */
export function inLine(
  all: readonly Says[],
  { x, y, high }: Pick<Rect, "x" | "y" | "high">,
  apart: number,
  wideOf: (words: string) => number,
): readonly Word[] {
  let left = x;
  return all.map(({ words, isOn = false, turn }) => {
    const rect = { x: left, y, wide: Math.ceil(wideOf(words)), high };
    left += rect.wide + apart;
    return { words, rect, isOn, ...(turn && { turn }) };
  });
}
/** So far the patch behind the one that's shown goes on beside it, above it and below it. A "p" goes below its line. */
const [PAD, ABOVE, BELOW] = [4, 2, 3];
/** Between two words there is room for the patches of both. */
const APART = PAD * 2 + 2;
export const patchOf = ({ x, y, wide, high }: Rect): Rect => ({
  ...{ x: x - PAD, y: y - ABOVE, wide: wide + PAD * 2, high: high + ABOVE + BELOW },
});
/**
 * So far a sign, or the patch of a word, stays away from the corner, because the remarks have it. And so far a word stays
 * away from whatever else stands on the edge.
 */
const [ASIDE, BESIDE] = [18, ROOM * 2 + 6];

/** Nothing comes back for a box without states, or when nobody could read them. Those of a page stand beside its name. */
export function statesOf(part: Part, cell: Cell, lettering: Lettering): readonly Word[] {
  const { letters, zoom, isHeld } = lettering;
  const { at, up, box, texts } = cell;
  // What is wrong with a field is said beside it, also when it's a part used again.
  const isOwn = (box.same === undefined || texts !== undefined) && (up >= 0 || isHeld);
  const given = isOwn && part.isThere[at] ? statesAt(part, at) : undefined;
  if (!given || letters.size * zoom < LEAST) {
    return [];
  }
  const wideOf = (words: string): number => lettering.wideOf(words, letters);
  const { from, to, y } = roomOn(part, cell, lettering);
  for (const all of waysToSay(given)) {
    const line = inLine(all, { x: 0, y, high: letters.line }, APART, wideOf);
    const { x = 0, wide = 0 } = line.at(-1)?.rect ?? {};
    const left = to - x - wide;
    if (left >= from) {
      return line.map((one) => ({ ...one, rect: { ...one.rect, x: one.rect.x + left } }));
    }
  }
  return [];
}
/** From the name of the box to its corner. When another box in there has the same corner, only up to the words of that. */
function roomOn(
  part: Part,
  cell: Cell,
  lettering: Lettering,
): { readonly from: number; readonly to: number; readonly y: number } {
  const { x, y, wide } = rectAt(part, cell.at);
  const { line } = lettering.letters;
  const name = cell.named === "middle" ? undefined : labelOf(part, cell, lettering)?.rect;
  let to = x + wide - ASIDE - PAD;
  for (const one of part.list.cells.slice(cell.at + 1, cell.end)) {
    const own = rectAt(part, one.at);
    const isSame = Math.abs(own.y - y) < line && Math.abs(own.x + own.wide - x - wide) < ASIDE;
    const [first] = isSame && !isLifted(one) ? statesOf(part, one, lettering) : [];
    if (first) {
      to = first.rect.x - BESIDE;
      break;
    }
  }
  return {
    ...{ from: name ? name.x + name.wide + BESIDE - ROOM : x + ROOM + PAD, to },
    y: y + (cell.named === "top" ? UNDER : -line / 2),
  };
}
/** A part used again has a small sign there instead: two pages, one behind the other. */
export function signOf(
  part: Part,
  { at, box, named }: Cell,
  { letters, zoom }: Lettering,
): Rect | undefined {
  const { x, y, wide } = rectAt(part, at);
  const { line, size } = letters;
  const isRead = part.isThere[at] && size * zoom >= LEAST && wide > line * 3;
  const top = y + (named === "top" ? UNDER : -line / 2);
  return box.same !== undefined && isRead
    ? { x: x + wide - ASIDE - line, y: top, wide: line, high: line }
    : undefined;
}

// --- where all of that stands

/** Whether what a box says goes on in the next line. In a field, it only does where there are always several, and in a choice never. */
export const canWrap = (cell: Cell): boolean =>
  !looksLikeField(cell.box.kind) || (isRolling(cell) && cell.upTo === undefined);
/** So far below its upper edge the words of a box begin. In a field for many lines, that's where the first one always is. */
export function topOf(cell: Cell, high: number, lines: number): number {
  const { padY, words } = cell.look;
  const spare = isRolling(cell) ? 0 : Math.max(0, high - padY * 2 - lines * words.line);
  return padY + spare / 2;
}
/** Where the lines stand in which a box says something. As with its name, the pen asks this as well. */
export function linesOn(part: Part, cell: Cell, lines: readonly Line[]): readonly Rect[] {
  const { padX, lead, middle, words } = cell.look;
  const { x, y, wide, high } = rectAt(part, cell.at);
  const top = y + topOf(cell, high, lines.length);
  return lines.map((line, k) => {
    const left = middle
      ? cell.clamp !== undefined
        ? Math.max(padX + lead, (wide - line.wide) / 2)
        : (wide - line.wide) / 2
      : padX + lead;
    return { x: x + left, y: top + k * words.line, wide: line.wide, high: words.line };
  });
}
/** Those that one can read. A field shows no more of them than it has room for. */
export function readOn(part: Part, cell: Cell, lines: readonly Line[]): readonly Rect[] {
  const all = linesOn(part, cell, canWrap(cell) ? lines : lines.slice(0, 1));
  const { y, high } = rectAt(part, cell.at);
  return isRolling(cell) ? all.filter((line) => line.y < y + high) : all;
}
type Named = NonNullable<Cell["named"]>;
type Size = Pick<Rect, "wide" | "high">;
const rectAt = ({ x, y, w, h }: Part, at: number): Rect => ({
  ...{ x: x[at] ?? 0, y: y[at] ?? 0, wide: w[at] ?? 0, high: h[at] ?? 0 },
});
const hasRoom = (named: Named, { wide, high }: Rect, needed: Size): boolean =>
  needed.wide <= wide - 4 && (named !== "middle" || needed.high <= high * 0.8);
function cornerOf(named: Named, { x, y, wide, high }: Rect, needed: Size): Pick<Rect, "x" | "y"> {
  const left = named === "middle" ? (wide - needed.wide) / 2 : 6;
  const top = { edge: -needed.high / 2, top: UNDER, middle: (high - needed.high) / 2 }[named];
  return { x: x + left, y: y + top };
}
