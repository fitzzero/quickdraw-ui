// Where the words of arrows stand: each on its own arrow, and never on other words, on the head of an arrow or on
// the name of a box. Whoever finds no free place gets none. It follows from the board alone, so it's the same
// for everybody.
import {
  between,
  center,
  end,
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
/** So far from each other words stay at least, and rather so far from a name. And so large is the head of an arrow. */
const [APART, CLOSE, HEAD] = [2, 8, 9];
/** Words and a line that lie beside each other for no longer than this have nothing to do with each other. */
const TOUCHES = 4;
/** Arrows and pieces that are about as long count as equally long. So a small move seldom changes the order. */
const ABOUT = 48;
/**
 * What a place costs: on the next piece, in the next row beside it, a pixel further, close to a name, over a line, over
 * a page, and outside of what one sees of the whole board.
 */
const COSTS = { piece: 3, row: 1, far: 0.02, close: 0.5, line: 6, page: 4, out: 4 } as const;

/** Words that begin somewhere in here would run into something. With a cost they still can, or else it's no place. */
interface Span {
  readonly from: number;
  readonly to: number;
  readonly cost: number;
}
/** Where words can stand on a piece or beside it: in the middle, or so far away from there to both sides. */
interface Row {
  readonly at: number;
  readonly room: number;
  readonly spans: readonly Span[];
}
/** One straight piece of an arrow, with all rows that its words can have there. */
interface Stretch {
  readonly way: Way;
  /** How large its words are along it, and across it. */
  readonly own: number;
  readonly across: number;
  readonly middle: number;
  /** The best one first. Mostly nobody has to look at the others. */
  readonly rows: readonly (() => Row)[];
}
interface Speaking {
  readonly k: number;
  readonly wide: number;
  /** All that its words could ever cover. */
  readonly reach: Rect;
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
  let order = speakingOf(all, wideOf, taken, seen);
  let best = placeAll(order);
  // Others often have a second place. So whoever only has those in its way comes first once, and that counts when more
  // of them have a place then.
  for (const one of best.crowded) {
    const next = [one, ...order.filter((another) => another !== one)];
    const found = placeAll(next, best);
    [best, order] = found.places.size > best.places.size ? [found, next] : [best, order];
  }
  return all.map((_, k) => best.places.get(k));
}
interface Round {
  readonly places: ReadonlyMap<number, Rect>;
  /** Those without a place that only have other words in their way. */
  readonly crowded: ReadonlySet<Speaking>;
}
/** Each gets the best place that those before it have left. Whoever has nothing new around it keeps what it had. */
function placeAll(order: readonly Speaking[], before?: Round): Round {
  const [places, crowded] = [new Map<number, Rect>(), new Set<Speaking>()];
  const changed: Rect[] = [];
  for (const [n, one] of order.entries()) {
    const was = before?.places.get(one.k);
    const isKnown = before && n > 0 && !changed.some((rect) => isMet(rect, one.reach));
    const { place, isCrowded } = isKnown
      ? { place: was, isCrowded: before.crowded.has(one) }
      : placeOf(one, [...places.values()]);
    if (place) {
      places.set(one.k, place);
    } else if (isCrowded) {
      crowded.add(one);
    }
    if (was?.x !== place?.x || was?.y !== place?.y) {
      changed.push(...[was, place].flatMap((rect) => rect ?? []));
    }
  }
  return { places, crowded };
}
/** All that have something to say, the shortest ones first, because those have the fewest places. */
function speakingOf(
  all: readonly Speaker[],
  wideOf: (words: string) => number,
  taken: readonly Rect[],
  seen: Rect | undefined,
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
    const lines = pieces.flatMap((those, n) => (n === k ? [] : those));
    const near = { taken: lies.filter((one) => isMet(one, reach, CLOSE)), lines, pages, seen };
    const longest = [...own.keys()].sort(
      (one, two) => about(own[two] as Rect) - about(own[one] as Rect) || one - two,
    );
    const stretches = longest.map((n) => once(() => stretchOf(own[n] as Rect, wide, near)));
    return { k, wide, reach, stretches };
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
/** What could be in the way of words. */
interface Near {
  /** Names, and heads of arrows. */
  readonly taken: readonly Rect[];
  /** Pieces of other arrows. */
  readonly lines: readonly Rect[];
  readonly pages: readonly Rect[];
  readonly seen: Rect | undefined;
}
function stretchOf(piece: Rect, wide: number, all: Near): Stretch {
  const [reach, way] = [reachOf(piece, wide), wayOf(piece)];
  const near = {
    ...{ seen: all.seen, pages: all.pages.filter((one) => isMet(one, reach)) },
    taken: all.taken.filter((one) => isMet(one, reach, CLOSE)),
    lines: all.lines.filter((one) => isMet(one, reach, CLEAR)),
  };
  const [own, across] = way === 0 ? [wide, HIGH] : [HIGH, wide];
  const [line, spare] = [start(piece, other(way)), size(piece, way) - own];
  // On the line, one still sees both of its ends. Beside it, words can stick out.
  const beside = Math.abs(spare) / 2 + Math.min(own, own + spare) * STICKS;
  const rowAt = (at: number, off: number): (() => Row) =>
    once(() => ({
      ...{ at, room: off === 0 ? spare / 2 - SEEN[way] : beside },
      spans: spansIn({ way, own, across }, at, off, near),
    }));
  return {
    ...{ way, own, across, middle: center(piece, way) - own / 2 },
    // On the line first, then above it and below it, and then the same a bit further away.
    rows: [
      rowAt(line - across / 2, 0),
      ...[OFF, CLEAR].flatMap((off) => [rowAt(line - off - across, off), rowAt(line + off, off)]),
    ],
  };
}
type Words = Pick<Stretch, "way" | "own" | "across">;
const [NEVER, ALWAYS] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
/** From where to where words in this row would come nearer than that to one of these. */
function spansBeside(
  { way, own, across }: Words,
  at: number,
  rects: readonly Rect[],
  by: number,
  cost = ALWAYS,
): readonly Span[] {
  const [down, found] = [other(way), new Array<Span>()];
  for (const rect of rects) {
    if (start(rect, down) < at + across + by && end(rect, down) > at - by) {
      found.push({ from: start(rect, way) - own - by, to: end(rect, way) + by, cost });
    }
  }
  return found;
}
/** All that words could run into in this row, which is so far from their own line. */
function spansIn(words: Words, at: number, off: number, near: Near): readonly Span[] {
  const { taken, lines, pages, seen } = near;
  const { way, own, across } = words;
  const down = other(way);
  // Nearer to another line than to their own one, one would read them as the words of that other arrow.
  const wrong = lines.filter(
    (one) =>
      wayOf(one) === way && Math.max(0, start(one, down) - at - across, at - end(one, down)) < off,
  );
  const isOut = seen && (at < start(seen, down) || at + across > end(seen, down));
  const [first, last] =
    seen && !isOut ? [start(seen, way), end(seen, way) - own] : [ALWAYS, ALWAYS];
  return [
    ...spansBeside(words, at, taken, APART),
    ...wrong.map((one) => ({
      ...{ from: start(one, way) - own + TOUCHES, to: end(one, way) - TOUCHES, cost: ALWAYS },
    })),
    ...spansBeside(words, at, taken, CLOSE, COSTS.close),
    ...spansBeside(words, at, lines, OFF + 1, COSTS.line),
    ...spansBeside(words, at, pages, 0, COSTS.page),
    ...(seen ? [{ from: NEVER, to: first, cost: COSTS.out }] : []),
    ...(seen ? [{ from: last, to: ALWAYS, cost: COSTS.out }] : []),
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
/** What it costs when words begin here. */
function costAt(at: number, spans: readonly Span[]): number {
  let sum = 0;
  for (const { from, to, cost } of spans) {
    sum += at > from && at < to ? cost : 0;
  }
  return sum;
}

/**
 * The best free place in a row that costs less than this. It's in the middle, or right beside something that is in its
 * way there. So nobody has to look anywhere else.
 */
function bestIn(
  stretch: Stretch,
  { at, room, spans }: Row,
  words: readonly Rect[],
  most: number,
): { along?: number; cost: number; isCrowded: boolean; readonly at: number } {
  const best: ReturnType<typeof bestIn> = { at, cost: most, isCrowded: false };
  const others = spansBeside(stretch, at, words, APART);
  const look = (along: number): void => {
    const far = Math.abs(along - stretch.middle);
    const cost = far * COSTS.far + (far <= room ? costAt(along, spans) : best.cost);
    if (cost < best.cost && costAt(along, others) > 0) {
      best.isCrowded = true;
    } else if (cost < best.cost) {
      [best.along, best.cost] = [along, cost];
    }
  };
  look(stretch.middle);
  for (const { from, to } of best.cost > 0 ? [...spans, ...others] : []) {
    look(from);
    look(to);
  }
  return best;
}
/**
 * The best free place: on its longest piece, in the middle, unless that costs more than another one. `isCrowded` says
 * that somewhere only other words were in the way.
 */
function placeOf(
  { wide, reach, stretches }: Speaking,
  all: readonly Rect[],
): { readonly place: Rect | undefined; readonly isCrowded: boolean } {
  const words = all.filter((one) => isMet(one, reach));
  let [best, least]: [Rect | undefined, number] = [undefined, Number.POSITIVE_INFINITY];
  let isCrowded = false;
  for (const [n, stretchNow] of stretches.entries()) {
    if (n * COSTS.piece >= least) {
      break;
    }
    const stretch = stretchNow();
    for (const [k, rowNow] of stretch.rows.entries()) {
      const first = n * COSTS.piece + k * COSTS.row;
      if (first >= least) {
        break;
      }
      const found = bestIn(stretch, rowNow(), words, least - first);
      isCrowded ||= found.isCrowded;
      if (found.along !== undefined) {
        const [x, y] = stretch.way === 0 ? [found.along, found.at] : [found.at, found.along];
        [best, least] = [{ x, y, wide, high: HIGH }, first + found.cost];
      }
    }
  }
  return { place: best, isCrowded };
}
