// How a sentence on the board looks from afar: large enough to read. So it grows, away from the page that it belongs
// to, and only into free room. That's for the eye alone. Where it stands and how large it is there stays the same.
import { center, end, meet, type Point, type Rect, start, type Way } from "#board/rect";

/** The letters of a sentence at its real size. They are larger than all names. */
export const WORDS = { size: 22, line: 30 } as const;
/** On the screen they never get smaller than this, as long as there is room. Those of a page's name have 13. */
const LEAST = 15;
/** From further away than this, one sees only the first line. Nobody could read the others there. */
const FAR = 0.45;
/** So much of the screen right above a page belongs to its name. */
export const NAME = 24;
/** So far a sentence stays away from a page, and from another sentence beside it. */
const GAP = 12;
/** Nobody goes so far away that it would have to be larger than this. */
const MOST = 40;

/** A sentence as it stands on the board. */
export interface Written {
  readonly rect: Rect;
  readonly lines: readonly unknown[];
  /** What one reads of it from afar. */
  readonly first: { readonly wide: number };
}
/** And as one sees it. */
export interface Heading {
  readonly rect: Rect;
  /** So many times as large as it is. */
  readonly by: number;
  /** So many of its lines one sees, from the first one on. */
  readonly lines: number;
}

/** Whatever takes up room: where it is, and how far it goes each time that it's as large again. */
interface Grows extends Rect {
  readonly by: Point;
}
/** A sentence that grows out of one of its corners. */
interface Growing extends Grows {
  readonly lines: number;
  /** The page that it stands right above. Between the two there is the name of that page. */
  readonly above: Rect | undefined;
}
/** All that is the same from wherever one looks. So nothing jumps while somebody zooms. */
interface Known {
  readonly growing: readonly Growing[];
  /** How large each of them could ever get. */
  readonly most: readonly number[];
  /** The names that each one comes to when it grows down. */
  readonly names: readonly (readonly Name[])[];
  /** Those that stand above the same page. They go up together. */
  readonly stacks: readonly Stack[];
}
/** The name of a page below a sentence. */
interface Name {
  /** From how many times its size on the sentence is above it, and not beside it. */
  readonly beside: number;
  /** How far the page is away from the upper end of the sentence. */
  readonly down: number;
}
interface Stack {
  readonly page: Rect;
  readonly own: readonly { readonly at: number; readonly ceiling: number }[];
}

/** All sentences of a board. One sees them the same way whenever the board and the zoom are the same. */
export class Headings {
  private readonly all: readonly Written[];
  private readonly pages: readonly Rect[];
  /** Whole sentences, and only their first lines. */
  private near: Known | undefined;
  private far: Known | undefined;

  constructor(all: readonly Written[], pages: readonly Rect[]) {
    [this.all, this.pages] = [all, pages];
  }
  at(zoom: number): readonly Heading[] {
    const { all, pages } = this;
    const wanted = LEAST / WORDS.size / zoom;
    if (wanted <= 1) {
      return all.map(({ rect, lines }) => ({ rect, by: 1, lines: lines.length }));
    }
    if (zoom < FAR) {
      this.far ??= know(all, pages, true);
      return look(this.far, wanted, NAME / zoom);
    }
    this.near ??= know(all, pages, false);
    return look(this.near, wanted, NAME / zoom);
  }
}
/** `wanted` is how large they should be, and `name` how high the name of a page is on the board now. */
function look(
  { growing, most, names, stacks }: Known,
  wanted: number,
  name: number,
): readonly Heading[] {
  const by = growing.map((one, k) => {
    // It ends above the names of the pages there. The further away one is, the more of the board those take.
    const room = (names[k] ?? []).map(({ beside, down }) =>
      Math.max(beside, (down - name) / Math.abs(one.by[1])),
    );
    return Math.min(wanted, most[k] ?? 1, ...room);
  });
  const up = growing.map(() => 0);
  for (const { page, own } of stacks) {
    // The name of the page gets its place below them. Where there isn't room for both, the name goes.
    const lowest = Math.max(...own.map(({ at }) => growing[at]?.y ?? 0));
    const room = own.map(({ at, ceiling }) => {
      const one = growing[at];
      return one ? grown(one, by[at] ?? 1).y - ceiling : 0;
    });
    const far = Math.max(0, Math.min(name - page.y + lowest, ...room));
    for (const { at } of own) {
      up[at] = far;
    }
  }
  return growing.map((one, k) => {
    const rect = grown(one, by[k] ?? 1);
    return { rect: { ...rect, y: rect.y - (up[k] ?? 0) }, by: by[k] ?? 1, lines: one.lines };
  });
}

// --- what is the same from everywhere

function know(all: readonly Written[], pages: readonly Rect[], isFar: boolean): Known {
  const growing = all.map((one) => cornerOf(one, pages, isFar));
  const most = mostOf(growing, pages);
  const largest = growing.map((one, k) => grown(one, most[k] ?? 1));
  const above = new Set(growing.flatMap((one) => one.above ?? []));
  return {
    ...{ growing, most, names: growing.map((one) => namesBelow(one, pages)) },
    stacks: [...above].map((page) => {
      const isOwn = (at: number): boolean => growing[at]?.above === page;
      const others = [
        ...pages.map((rect) => ({ ...rect, high: rect.high + GAP })),
        ...largest.filter((_, at) => !isOwn(at)),
      ];
      return {
        page,
        own: largest.flatMap((rect, at) =>
          isOwn(at) ? [{ at, ceiling: ceilingOver(rect, others) }] : [],
        ),
      };
    }),
  };
}
/** Mostly a sentence stands above what it's about, or before it. So a page that comes before it is further away. */
const AFTER = 2;
function awayFrom(rect: Rect, page: Rect): number {
  const away = (way: Way): number =>
    Math.max(0, start(page, way) - end(rect, way), (start(rect, way) - end(page, way)) * AFTER);
  return Math.hypot(away(0), away(1));
}
/** Which corner of a sentence stays where it is: the one toward the page that it belongs to. */
function cornerOf(
  { rect, lines, first }: Written,
  pages: readonly Rect[],
  isFar: boolean,
): Growing {
  let page: Rect | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const one of pages) {
    const away = awayFrom(rect, one);
    if (away < least) {
      [page, least] = [one, away];
    }
  }
  const [wide, high] = isFar ? [first.wide, rect.high / lines.length] : [rect.wide, rect.high];
  const isBefore = (way: Way): boolean => page !== undefined && end(rect, way) <= start(page, way);
  const [toLeft, toTop] = [isBefore(0), isBefore(1)];
  return {
    ...{ x: toLeft ? end(rect, 0) : rect.x, y: toTop ? end(rect, 1) : rect.y, wide: 0, high: 0 },
    ...{ by: [toLeft ? -wide : wide, toTop ? -high : high], lines: isFar ? 1 : lines.length },
    above: toTop && page && meet(rect, page, 0) > 0 ? page : undefined,
  };
}
const still = (page: Rect): Grows => ({ ...page, by: [0, 0] });
/** What it takes up when it's so many times as large. */
const grown = ({ x, y, wide, high, by: [right, down] }: Grows, by: number): Rect => ({
  ...{ x: x + Math.min(0, right) * by, y: y + Math.min(0, down) * by },
  ...{ wide: wide + Math.abs(right) * by, high: high + Math.abs(down) * by },
});

/** From how many times their size on the first one begins before the second one ends. */
function passes(one: Grows, two: Grows, way: Way, gap: number): number {
  const far = start(one, way) - end(two, way) - gap;
  const by = Math.max(0, two.by[way]) - Math.min(0, one.by[way]);
  return far < 0 ? 0 : by > 0 ? far / by : Number.POSITIVE_INFINITY;
}
/** From how many times its size on a sentence lies on something in this direction. */
const reaches = (one: Growing, two: Grows, way: Way, gap: number): number =>
  Math.max(passes(one, two, way, gap), passes(two, one, way, gap));

function mostOf(growing: readonly Growing[], pages: readonly Rect[]): readonly number[] {
  const most = growing.map(() => MOST);
  const stop = (k: number, by: number): void => {
    most[k] = Math.min(most[k] ?? MOST, by);
  };
  for (const [k, one] of growing.entries()) {
    for (const page of pages) {
      const two = still(page);
      stop(k, Math.max(reaches(one, two, 0, GAP), reaches(one, two, 1, GAP)));
    }
    for (const [l, two] of growing.slice(0, k).entries()) {
      const [own, others] = together(one, two);
      stop(k, own);
      stop(l, others);
    }
  }
  // Two that stand on each other already are as large as they are.
  return most.map((by) => Math.max(1, by));
}
/**
 * How large two sentences can get before they lie on each other. If they go towards each other, both of them stop
 * there. Otherwise it's only the one that is in the way.
 */
function together(one: Growing, two: Growing): readonly [one: number, two: number] {
  const all = [
    ...[passes(one, two, 0, GAP), passes(two, one, 0, GAP)],
    ...[passes(one, two, 1, 0), passes(two, one, 1, 0)],
  ];
  const by = Math.max(...all);
  const at = all.indexOf(by);
  const way = at < 2 ? 0 : 1;
  const [first, second] = at % 2 === 0 ? [one, two] : [two, one];
  const [isFirst, isSecond] = [by === 0 || first.by[way] < 0, by === 0 || second.by[way] > 0];
  const [isOne, isTwo] = first === one ? [isFirst, isSecond] : [isSecond, isFirst];
  return [isOne ? by : MOST, isTwo ? by : MOST];
}
function namesBelow(one: Growing, pages: readonly Rect[]): readonly Name[] {
  return pages.flatMap((page) => {
    const two = still(page);
    // One that stands right beside a page can stay as large as it is.
    const beside = Math.max(reaches(one, two, 0, GAP), Math.min(1, reaches(one, two, 0, 0)));
    return one.by[1] > 0 && page.y > one.y && beside < MOST
      ? [{ beside, down: page.y - one.y }]
      : [];
  });
}
/** The lower end of whatever is above this. That's also where somebody else could still grow to. */
function ceilingOver(rect: Rect, others: readonly Rect[]): number {
  const above = others.filter(
    (one) =>
      end(one, 1) <= center(rect, 1) && one.x < end(rect, 0) + GAP && end(one, 0) + GAP > rect.x,
  );
  return Math.max(Number.NEGATIVE_INFINITY, ...above.map((one) => end(one, 1)));
}
