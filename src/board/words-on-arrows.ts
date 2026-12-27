// Where the words of arrows stand: each on its own arrow, and never on other words, on the head of an arrow or on
// the name of a box. Whoever finds no free place gets none. It follows from the board alone, so it's the same
// for everybody.
import { isIn } from "#board/lanes";
import {
  between,
  center,
  end,
  meet,
  other,
  type Point,
  type Rect,
  size,
  spanOf,
  start,
  type Way,
} from "#board/rect";
import { type Path, piecesOf } from "#board/route";

/** An arrow that does something. All of it counts in pixels of the window, however far away the board is. */
export interface Speaker {
  readonly name: string;
  readonly does: string;
  readonly path: Path;
  /** The pages that its words had better not cover. */
  readonly pages?: readonly Rect[];
}
/** How high its words are, and the room at both of their ends. */
export const [HIGH, PAD] = [16, 6] as const;
/** So far away from their line they stand above it, or beside it. And so far they clear a head. */
const [OFF, CLEAR] = [4, 11];
/** Beside a line, so much of the shorter one of both needn't be at the other one. */
const STICKS = 0.45;
/** So much of a line has to be seen at both ends of its words, across and down. */
const SEEN = [12, 6] as const;
/** So far from each other words stay at least, and so large is the head of an arrow. */
const [APART, HEAD] = [2, 9];
/** Arrows and pieces that are about as long count as equally long. So a small move seldom changes the order. */
const ABOUT = 48;
/**
 * What a place costs: on the next piece, in the next row beside it, a pixel further, over a line, over a page, and
 * outside of what one sees of the whole board.
 */
const COSTS = { piece: 3, row: 1, far: 0.02, line: 6, page: 4, out: 4 } as const;

/** Where words can stand beside a piece, or on it: so far from the line, and from the middle so far to both sides. */
interface Row {
  readonly off: number;
  readonly at: number;
  readonly room: number;
}
/** One straight piece of an arrow, with what its words could run into there. */
interface Stretch {
  readonly way: Way;
  readonly rows: readonly Row[];
  /** Where words begin that stand in the middle of it. */
  readonly middle: number;
  /** Names, and heads of arrows. */
  readonly taken: readonly Rect[];
  /** Pieces of other arrows, and those of them that run in the same direction. */
  readonly lines: readonly Rect[];
  readonly beside: readonly Rect[];
  readonly pages: readonly Rect[];
}
interface Speaking {
  readonly k: number;
  readonly wide: number;
  /** The longest one first. Mostly nobody has to look at the others. */
  readonly stretches: readonly (() => Stretch)[];
}

/**
 * For each of them the place of its words, or nothing where there is no room. `seen` is what one sees of the whole
 * board. Words that stick out there still could be read, but not at once.
 */
export function placeWords(
  all: readonly Speaker[],
  wideOf: (words: string) => number,
  taken: readonly Rect[],
  seen?: Rect,
): readonly (Rect | undefined)[] {
  let order = speakingOf(all, wideOf, taken);
  let best = placeAll(order, seen);
  // Others often have a second place. So whoever only has those in its way comes first once, and that counts when more
  // of them have a place then.
  for (const one of best.crowded) {
    const next = [one, ...order.filter((another) => another !== one)];
    const found = placeAll(next, seen);
    [best, order] = found.places.size > best.places.size ? [found, next] : [best, order];
  }
  return all.map((_, k) => best.places.get(k));
}
/** Each gets the best place that those before it have left. */
function placeAll(
  order: readonly Speaking[],
  seen: Rect | undefined,
): { readonly places: ReadonlyMap<number, Rect>; readonly crowded: readonly Speaking[] } {
  const [places, crowded] = [new Map<number, Rect>(), new Array<Speaking>()];
  for (const one of order) {
    const { place, isCrowded } = placeOf(one, [...places.values()], seen);
    if (place) {
      places.set(one.k, place);
    } else if (isCrowded) {
      crowded.push(one);
    }
  }
  return { places, crowded };
}
/** All that have something to say, the shortest ones first, because those have the fewest places. */
function speakingOf(
  all: readonly Speaker[],
  wideOf: (words: string) => number,
  taken: readonly Rect[],
): readonly Speaking[] {
  const pieces = all.map(({ path }) => piecesOf(path));
  const lies = [...taken, ...all.map(({ path }) => headOf(path))];
  const inOrder = [...all.keys()]
    .filter((k) => all[k]?.does !== "")
    .map((k) => ({ k, name: all[k]?.name ?? "", long: about(...(pieces[k] ?? [])) }))
    .sort((one, two) => one.long - two.long || (one.name < two.name ? -1 : 1));
  return inOrder.map(({ k }) => {
    const { does, pages = [] } = all[k] as Speaker;
    const [own, wide] = [pieces[k] ?? [], wideOf(does) + PAD * 2];
    const reach = reachOf(spanOf(own), wide);
    const near = lies.filter((one) => isMet(one, reach));
    const others = pieces.flatMap((those, n) => (n === k ? [] : those));
    const longest = [...own.keys()].sort(
      (one, two) => about(own[two] as Rect) - about(own[one] as Rect) || one - two,
    );
    const stretches = longest.map((n) =>
      once(() => stretchOf(own[n] as Rect, wide, near, others, pages)),
    );
    return { k, wide, stretches };
  });
}
/** How long they are together, but only about. */
const about = (...pieces: readonly Rect[]): number =>
  Math.round(pieces.reduce((sum, { wide, high }) => sum + wide + high, 0) / ABOUT);
function once<T>(find: () => T): () => T {
  let found: T | undefined;
  return () => (found ??= find());
}
/** All that words beside something could ever cover. */
const reachOf = ({ x, y, wide, high }: Rect, words: number): Rect => ({
  ...{ x: x - words - CLEAR, y: y - HIGH - CLEAR },
  ...{ wide: wide + (words + CLEAR) * 2, high: high + (HIGH + CLEAR) * 2 },
});
function stretchOf(
  piece: Rect,
  wide: number,
  near: readonly Rect[],
  others: readonly Rect[],
  pages: readonly Rect[],
): Stretch {
  const [reach, way] = [reachOf(piece, wide), wayOf(piece)];
  const lines = others.filter((one) => isMet(one, reach, CLEAR));
  return {
    ...{ way, rows: rowsOn(piece, way, wide) },
    middle: center(piece, way) - (way === 0 ? wide : HIGH) / 2,
    ...{ lines, beside: lines.filter((one) => wayOf(one) === way) },
    taken: near.filter((one) => isMet(one, reach)),
    pages: pages.filter((one) => isMet(one, reach)),
  };
}
/** On the line first, then above it and below it, and then the same a bit further away. */
function rowsOn(piece: Rect, way: Way, wide: number): readonly Row[] {
  const [own, across] = way === 0 ? [wide, HIGH] : [HIGH, wide];
  const [line, spare] = [start(piece, other(way)), size(piece, way) - own];
  // On the line, one still sees both of its ends. Beside it, words can stick out.
  const beside = Math.abs(spare) / 2 + Math.min(own, own + spare) * STICKS;
  return [
    { off: 0, at: line - across / 2, room: spare / 2 - SEEN[way] },
    ...[OFF, CLEAR].flatMap((off) => [
      { off, at: line - off - across, room: beside },
      { off, at: line + off, room: beside },
    ]),
  ];
}
/** Its last pixels, where one sees which way it goes. */
function headOf(path: Path): Rect {
  const [before, tip] = path.slice(-2) as [Point, Point];
  const [x, y] = [Math.sign(tip[0] - before[0]), Math.sign(tip[1] - before[1])];
  const { x: left, y: top, wide, high } = between([tip[0] - x * HEAD, tip[1] - y * HEAD], tip);
  const [across, down] = [x === 0 ? HEAD : 0, y === 0 ? HEAD : 0];
  return { x: left - across, y: top - down, wide: wide + across * 2, high: high + down * 2 };
}

const wayOf = ({ high }: Rect): Way => (high === 0 ? 0 : 1);
const isMet = (one: Rect, two: Rect, by = APART): boolean =>
  one.x < two.x + two.wide + by &&
  two.x < one.x + one.wide + by &&
  one.y < two.y + two.high + by &&
  two.y < one.y + one.high + by;
/** How far they are apart in this direction. */
const away = (one: Rect, two: Rect, way: Way): number =>
  Math.max(0, start(one, way) - end(two, way), start(two, way) - end(one, way));

/**
 * What this place costs because of whatever is around it. With other words on it, that's more than anything. And with a
 * name or a head on it, or nearer to another line than to its own one, it's no place at all.
 */
function costAt(
  place: Rect,
  off: number,
  { way, taken, lines, beside, pages }: Stretch,
  words: readonly Rect[],
  seen: Rect | undefined,
): number | undefined {
  const isTaken =
    taken.some((one) => isMet(one, place)) ||
    // Or one would read them as the words of that other arrow.
    beside.some((one) => meet(one, place, way) > 4 && away(one, place, other(way)) < off);
  if (isTaken) {
    return undefined;
  }
  if (words.some((one) => isMet(one, place))) {
    return Number.POSITIVE_INFINITY;
  }
  return (
    lines.filter((one) => isMet(one, place, OFF + 1)).length * COSTS.line +
    pages.filter((one) => isMet(one, place, 0)).length * COSTS.page +
    (seen && !isIn(place, seen) ? COSTS.out : 0)
  );
}
/**
 * The best free place: on its longest piece, in the middle, unless that costs more than another one. `isCrowded` says
 * that somewhere only other words were in the way.
 */
function placeOf(
  { wide, stretches }: Speaking,
  words: readonly Rect[],
  seen: Rect | undefined,
): { readonly place: Rect | undefined; readonly isCrowded: boolean } {
  let [best, least]: [Rect | undefined, number] = [undefined, Number.POSITIVE_INFINITY];
  let isCrowded = false;
  for (const [n, find] of stretches.entries()) {
    const first = n * COSTS.piece;
    if (first >= least) {
      break;
    }
    const stretch = find();
    const { way, rows, middle } = stretch;
    for (const [row, { off, at, room }] of rows.entries()) {
      const costs = first + row * COSTS.row;
      // From the middle to both sides, in steps that get longer.
      let step = way === 0 ? 6 : 4;
      for (let far = 0; far <= room && costs + far * COSTS.far < least; far += step, step *= 1.15) {
        for (const along of far === 0 ? [middle] : [middle - far, middle + far]) {
          const [x, y] = way === 0 ? [along, at] : [at, along];
          const place = { x, y, wide, high: HIGH };
          const more = costAt(place, off, stretch, words, seen);
          const cost = costs + far * COSTS.far + (more ?? 0);
          isCrowded ||= more === Number.POSITIVE_INFINITY;
          [best, least] = more !== undefined && cost < least ? [place, cost] : [best, least];
        }
      }
    }
  }
  return { place: best, isCrowded };
}
