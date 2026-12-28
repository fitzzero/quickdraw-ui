// What a page can click into that somebody pulls: the lines of the pages around it, the same distance as those have from
// each other, and their sizes. The thin lines that say why come from the place itself. So whatever they say is true.
import {
  center,
  distance,
  end,
  meet,
  other,
  type Point,
  type Rect,
  size,
  start,
  type Way,
} from "#board/rect";
import type { Goal } from "#board/snap";
import { DESK, type Pane, PHONE, type View } from "#board/view";

/** A page that is there already. */
export interface Other extends Rect {
  readonly name: string;
}
/** A thin line that says why something stands where it does, or is as large as it is. */
export interface Guide {
  readonly from: Point;
  readonly to: Point;
  /** With words, or with none of them (""), it's a length, and has two ends. Without any, it's one that others begin on. */
  readonly says?: string;
  /** The names of the pages that it's about. */
  readonly of: readonly string[];
}
/**
 * A line of the page that comes to lie on one of another page. 0 is where a page begins, 1 where it ends, and in between is
 * its middle.
 */
type Pair = readonly [own: number, theirs: number];
/** What somebody pulls: which lines of the page count, and the room on which side of it. */
export interface Pulled {
  readonly pairs: readonly Pair[];
  readonly hasBefore?: true;
  readonly hasAfter?: true;
}
/** All of it. Nobody wants its middle at the edge of another one. */
export const WHOLE: Pulled = {
  ...{ hasBefore: true, hasAfter: true },
  pairs: [
    [0, 0],
    [1, 1],
    [0.5, 0.5],
  ],
};
/** The corner where a hand begins to draw it. */
export const CORNER: Pulled = { pairs: [[0, 0]], hasBefore: true };
/** Its right or its lower edge. */
export const EDGE: Pulled = {
  hasAfter: true,
  pairs: [
    [1, 1],
    [1, 0],
    [1, 0.5],
  ],
};
/** Something that the page can click into. `at` is where it would begin then, also when it's only its edge that moves. */
export interface Line extends Goal {
  readonly pair?: Pair;
  /** It's a distance. That one is only true beside the others, so it can be over when the page goes up or down as well. */
  readonly isGap?: true;
}
const lineAt = (rect: Rect, way: Way, part: number): number =>
  start(rect, way) + size(rect, way) * part;
/** Nearer to each other than this, two lines are the same one, in pixels of the board. */
const SAME = 0.3;
const isSame = (one: number, two: number): boolean => Math.abs(one - two) < SAME;

/** What is further away than the next window, nobody has in mind. The nearest ones come first. */
export function nearBy(
  pages: readonly Other[],
  rect: Rect,
  { x, y, zoom }: View,
  pane: Pane,
): readonly Other[] {
  const [wide, high] = [(pane.wide / zoom) * 3, (pane.high / zoom) * 3];
  const room = { x: x - wide / 2, y: y - high / 2, wide, high };
  return pages
    .filter((one) => meet(one, room, 0) > 0 && meet(one, room, 1) > 0)
    .map((one) => ({ one, far: distance(one, rect) }))
    .sort((one, two) => one.far - two.far)
    .map(({ one }) => one);
}

// --- what it can click into

/** In line with another page. The edges come first, because their lines are easier to see. */
export const linesTo = (
  way: Way,
  rect: Rect,
  pages: readonly Other[],
  { pairs }: Pulled,
): readonly Line[] =>
  pairs.flatMap((pair) =>
    pages.map((one) => ({
      at: lineAt(one, way, pair[1]) - pair[0] * size(rect, way),
      key: `${pair.join()} ${one.name}`,
      pair,
    })),
  );
/**
 * As far from the next page as others are from each other, or right in the middle between two. Which ones stand beside it
 * depends on `calm`. That's the same place, but a hand that trembles changes nothing about it.
 */
export function gapsTo(
  way: Way,
  rect: Rect,
  calm: Rect,
  pages: readonly Other[],
  { hasBefore, hasAfter }: Pulled,
): readonly Line[] {
  const { before, after, gaps } = besideIn(way, calm, pages);
  const long = size(rect, way);
  const [first, last] = [hasBefore && before, hasAfter && after];
  const free = first && last ? start(last, way) - end(first, way) - long : 0;
  return [
    ...(first && last && free > 0 ? [gapAt(end(first, way) + free / 2, "between")] : []),
    ...gaps.flatMap(({ from, to, wide }) => {
      const key = `${from.name} ${to.name}`;
      return [
        ...(first ? [gapAt(end(first, way) + wide, `behind ${key}`)] : []),
        ...(last ? [gapAt(start(last, way) - wide - long, `before ${key}`)] : []),
      ];
    }),
  ];
}
const gapAt = (at: number, key: string): Line => ({ at, key, isGap: true });
/** Whether one sees a distance in this direction. */
export const hasGap = (way: Way, guides: readonly Guide[]): boolean =>
  guides.some(({ from, to, says }) => says !== undefined && from[way] !== to[way]);
/** As large as another page, or as a screen. */
export const sizesTo = (way: Way, rect: Rect, pages: readonly Other[]): readonly Line[] =>
  [...pages.map((one) => size(one, way)), PHONE[way], DESK[way]].map((long) => ({
    at: start(rect, way) + long - size(rect, way),
    key: `size ${long}`,
  }));

/** The room between two pages that follow each other. */
interface Gap {
  readonly from: Rect & Partial<Other>;
  readonly to: Rect & Partial<Other>;
  readonly wide: number;
}
const gapOf = (way: Way, from: Gap["from"], to: Gap["to"]): Gap => ({
  ...{ from, to },
  wide: start(to, way) - end(from, way),
});
interface Beside {
  /** The next page on each side. */
  readonly before: Other | undefined;
  readonly after: Other | undefined;
  /** All gaps between the others. */
  readonly gaps: readonly Gap[];
}
/** Those that stand in one row with it, or in one column: they share at least half of the lower one's height. */
function besideIn(way: Way, rect: Rect, pages: readonly Other[]): Beside {
  const across = other(way);
  const row = pages
    .filter((one) => {
      const least = Math.min(size(one, across), size(rect, across));
      return meet(one, rect, across) * 2 >= least;
    })
    .sort((one, two) => start(one, way) - start(two, way));
  const middle = center(rect, way);
  const gaps = row.slice(1).map((two, k) => gapOf(way, row[k] as Other, two));
  return {
    before: row.filter((one) => center(one, way) < middle).at(-1),
    after: row.find((one) => center(one, way) >= middle),
    gaps: gaps.filter(({ wide }) => wide > 0),
  };
}

// --- what one sees of that

/** What the hand has pulled in one direction, and what it has clicked into there. */
export interface Seen {
  readonly pulled: Pulled;
  readonly holds?: Line | undefined;
}
/** The lines for a page that has come to this place. There is one at most in each direction, and the distances. */
export function guidesFor(
  rect: Rect,
  pages: readonly Other[],
  seen: readonly (Seen | undefined)[],
): readonly Guide[] {
  const both = ([0, 1] as const).map((way) => {
    const { pulled, holds } = seen[way] ?? {};
    // First the one that it holds. Mostly pages are equally large, and then all three of its lines would say the same.
    const pairs = [...(holds?.pair ? [holds.pair] : []), ...(pulled?.pairs ?? [])];
    return { way, pulled, line: guideAt(way, rect, pages, pairs) };
  });
  const gaps = both.flatMap(({ way, pulled }) => {
    const inLine = both[other(way)]?.line?.of ?? [];
    return pulled ? gapsAt(way, rect, pages, pulled, inLine) : [];
  });
  return [...both.flatMap(({ line }) => line ?? []), ...gaps];
}
/** From the first page to the last one that is in line with this one. */
function guideAt(
  way: Way,
  rect: Rect,
  pages: readonly Other[],
  pairs: readonly Pair[],
): Guide | undefined {
  const across = other(way);
  for (const [own, theirs] of pairs) {
    const at = lineAt(rect, way, own);
    const same = pages.filter((one) => isSame(lineAt(one, way, theirs), at));
    if (same.length > 0) {
      const all = [rect, ...same];
      return {
        from: pointAt(way, at, Math.min(...all.map((one) => start(one, across)))),
        to: pointAt(way, at, Math.max(...all.map((one) => end(one, across)))),
        of: same.map(({ name }) => name),
      };
    }
  }
  return undefined;
}
const pointAt = (way: Way, along: number, across: number): Point =>
  way === 0 ? [along, across] : [across, along];
/**
 * How far it is to the next pages, where that says something: when one of them is in line with it, and when it's as far as
 * somewhere else in that row. Then one sees that gap as well.
 */
function gapsAt(
  way: Way,
  rect: Rect,
  pages: readonly Other[],
  { hasBefore, hasAfter }: Pulled,
  inLine: readonly string[],
): readonly Guide[] {
  const { before, after, gaps } = besideIn(way, rect, pages);
  const own = [
    ...(hasBefore && before ? [gapOf(way, before, rect)] : []),
    ...(hasAfter && after ? [gapOf(way, rect, after)] : []),
  ].filter(({ wide }) => wide > 0);
  const shown = own.flatMap((gap) => {
    const others = [...own.filter((one) => one !== gap), ...gaps];
    const like = others.find(({ wide }) => isSame(wide, gap.wide));
    const isInLine = [gap.from, gap.to].some(({ name }) => inLine.includes(name ?? ""));
    return like ? [gap, like] : isInLine ? [gap] : [];
  });
  const all = [...new Set(shown)];
  // Two that are as wide are easier to compare when both are at one height.
  const heights = all.map((gap) => sharedBy(way, gap));
  const [from, to] = [
    Math.max(...heights.map(([first]) => first)),
    Math.min(...heights.map(([, last]) => last)),
  ];
  return all.map((gap, k) => guideIn(way, gap, from < to ? [from, to] : heights[k]));
}
/** Nobody reads a longer name beside something. */
const LONG = 24;
/** The first words of a name, or of what a box says, in one line. */
export function briefly(words: string): string {
  const [line = ""] = words.trim().split(/\p{Cc}|[\u2028\u2029]/u);
  // Some letters count as two, and half of one is none.
  const letters = [...line.trim()];
  return letters.length > LONG ? `${letters.slice(0, LONG).join("").trim()}…` : letters.join("");
}
/** How large something is, as a line beside it. `out` is how far away from it that stands. */
export function sizeGuide(way: Way, rect: Rect, out: number, says = ""): Guide {
  const beside = end(rect, other(way)) + out;
  const [from, to] = [start(rect, way), end(rect, way)].map((at) => pointAt(way, at, beside));
  return { from: from as Point, to: to as Point, says, of: [] };
}
type Range = readonly [first: number, last: number];
/** The height that two pages have in common that stand beside each other. */
function sharedBy(way: Way, { from, to }: Gap): Range {
  const across = other(way);
  return [
    Math.max(start(from, across), start(to, across)),
    Math.min(end(from, across), end(to, across)),
  ];
}
/** From one page to the next one, in the middle of this height. */
function guideIn(way: Way, { from, to, wide }: Gap, [first, last]: Range = [0, 0]): Guide {
  return {
    from: pointAt(way, end(from, way), (first + last) / 2),
    to: pointAt(way, start(to, way), (first + last) / 2),
    says: String(Math.round(wide)),
    of: [from, to].flatMap(({ name }) => name ?? []),
  };
}
