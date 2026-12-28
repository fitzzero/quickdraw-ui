// What the window shows of a board, as three numbers. The view stays where the hand left it. So a new page
// goes where it's in sight, and the view moves only as far as it has to.
import { end, type Point, type Rect, spanOf, start } from "#board/rect";

export type { Point, Rect };

export interface View {
  /** The point of the board in the middle of the window. */
  readonly x: number;
  readonly y: number;
  /** How many pixels of the window one of the board takes. */
  readonly zoom: number;
}
/** The window, and how much of it something covers at its edges, such as a bar. */
export interface Pane {
  readonly wide: number;
  readonly high: number;
  readonly top: number;
  readonly bottom: number;
  readonly side: number;
  /** Something at that side covers so much more there. */
  readonly left?: number;
  readonly right?: number;
}
/** From so far away, a phone shows a row of ten pages, with its heading. */
const FARTHEST = 0.02;
const NEAREST = 6;
const between = (least: number, value: number, most: number): number =>
  Math.max(least, Math.min(value, most));

/** Which point of the board is below this one of the window. */
export const onBoard = ({ x, y, zoom }: View, { wide, high }: Pane, at: Point): Point => [
  x + (at[0] - wide / 2) / zoom,
  y + (at[1] - high / 2) / zoom,
];
export const onPane = ({ x, y, zoom }: View, { wide, high }: Pane, at: Point): Point => [
  (at[0] - x) * zoom + wide / 2,
  (at[1] - y) * zoom + high / 2,
];
/** Where a rectangle is in the window. It counts from this point of the board, such as the corner of its page. */
export function rectOnPane(view: View, pane: Pane, rect: Rect, from: Point = [0, 0]): Rect {
  const { zoom } = view;
  const [x, y] = onPane(view, pane, [rect.x + from[0], rect.y + from[1]]);
  return { x, y, wide: rect.wide * zoom, high: rect.high * zoom };
}
/** The view in which this point of the board is at this one of the window, as below two fingers. */
export function pinned({ wide, high }: Pane, zoom: number, point: Point, at: Point): View {
  const near = between(FARTHEST, zoom, NEAREST);
  const [x, y] = [point[0] - (at[0] - wide / 2) / near, point[1] - (at[1] - high / 2) / near];
  return { x, y, zoom: near };
}

/** The part of the window that nothing covers. */
export const clearIn = ({ wide, high, top, bottom, side, left = 0, right = 0 }: Pane): Rect => ({
  ...{ x: side + left, y: top, wide: Math.max(1, wide - side * 2 - left - right) },
  high: Math.max(1, high - top - bottom),
});
/** All of this in sight, as large as it fits, but not larger than it is. `most` says how near one may go. */
export function lookAt(pane: Pane, { x, y, wide, high }: Rect, most = 1): View {
  const clear = clearIn(pane);
  const zoom = between(FARTHEST, Math.min(clear.wide / wide, clear.high / high), most);
  const at: Point = [clear.x + clear.wide / 2, clear.y + clear.high / 2];
  return pinned(pane, zoom, [x + wide / 2, y + high / 2], at);
}
/** How an empty board begins: so near that the page of a phone fits in. */
export const firstView = (pane: Pane): View => {
  const { zoom } = lookAt(pane, { x: 0, y: 0, wide: 1, high: PHONE[1] + 60 });
  return { x: 0, y: 0, zoom };
};
/** Less than that, and nobody can draw in a page. But it has to get noticeably larger, or nothing moves. */
const [LEAST, NOTICED] = [300, 1.25];
/**
 * The view that is nearest to this one and shows all of a page, large enough to draw in it. Mostly it's
 * the same one. Something else needn't be so large, and `least` says how wide it has to be. When one sees more than
 * what one draws in, such as a part with its looks, `own` is only that.
 */
export function reveal(view: View, pane: Pane, page: Rect, least = LEAST, own = page): View {
  const clear = clearIn(pane);
  const { zoom } = view;
  const [wide, high] = [page.wide * zoom, page.high * zoom];
  const best = lookAt(pane, page);
  const isSmall = own.wide * zoom < least && best.zoom > zoom * NOTICED;
  if (isSmall || wide > clear.wide + 1 || high > clear.high + 1) {
    return best;
  }
  const [x, y] = onPane(view, pane, [page.x, page.y]);
  const by = [
    x - between(clear.x, x, end(clear, 0) - wide),
    y - between(clear.y, y, end(clear, 1) - high),
  ] as const;
  return { zoom, x: view.x + by[0] / zoom, y: view.y + by[1] / zoom };
}

/** Pages have the size of a real screen, whatever was drawn. */
export const [PHONE, DESK] = [[390, 844] as const, [1280, 800] as const];
/** What somebody means who draws this on the empty board: the page of a phone, or that of a desk. */
export function pageFrom(from: Point, to: Point): Rect {
  const [x, y] = [Math.min(from[0], to[0]), Math.min(from[1], to[1])];
  const isTall = Math.abs(to[1] - from[1]) > Math.abs(to[0] - from[0]) * 0.95;
  const [wide, high] = isTall ? PHONE : DESK;
  return { x, y, wide, high };
}

/** Something on the board, and how far away from it a page has to stay: beside it, and above or below. */
export interface Taken extends Rect {
  readonly gap: Point;
  /** It's a sentence, and no page. */
  readonly isWords?: boolean;
}
/** Something that goes to another place. */
export interface Going extends Rect {
  readonly isWords?: boolean;
}
/** Beside another page. Above it, there is its name. */
export const PAGE_GAP: Point = [40, 64];
/** A sentence often stands right above a page. There is still room for the page's name. */
export const WORDS_GAP: Point = [24, 40];
/** Two sentences may be as near to each other as somebody likes. */
const gapTo = (one: Going, other: Taken): Point | undefined =>
  one.isWords ? (other.isWords ? undefined : WORDS_GAP) : other.gap;
/** So little nearer than that is only a mistake of the computer. */
const NEARER = 0.01;

/**
 * No page lies on another one, or on a sentence. So this is the nearest free place to where somebody
 * drew it. How far the view would have to move for it counts as well, so mostly it doesn't.
 */
export function freePlace(page: Rect, all: readonly Taken[], view: View, pane: Pane): Rect {
  return freePlaceFor([page], all, view, pane)[0] ?? page;
}
/** Where the first of several can't be, because one of them would lie on something then. */
interface Zone {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly low: number;
}
function zonesFor(all: readonly Going[], first: Rect, taken: readonly Taken[]): Zone[] {
  const zones: Zone[] = [];
  for (const one of all) {
    const [x, y] = [one.x - first.x, one.y - first.y];
    for (const other of taken) {
      const gap = gapTo(one, other);
      if (gap) {
        zones.push({
          left: other.x - gap[0] - one.wide - x,
          right: end(other, 0) + gap[0] - x,
          top: other.y - gap[1] - one.high - y,
          low: end(other, 1) + gap[1] - y,
        });
      }
    }
  }
  return zones;
}
/** Whether it comes so near to this point. */
const isNear = ({ left, right, top, low }: Zone, [x, y]: Point, near: number): boolean =>
  x + near > left && x - near < right && y + near > top && y - near < low;
/** From above to below. */
const inOrder = (zones: Zone[]): readonly Zone[] => zones.sort((one, two) => one.top - two.top);
/** What is in the way up and down for one place across, from above to below: where it begins, and where it ends. */
function inTheWay(zones: readonly Zone[], x: number): readonly number[] {
  const all: number[] = [];
  let last = Number.NEGATIVE_INFINITY;
  // They come from above to below, so those that lie over each other are easy to join.
  for (const { left, right, top, low } of zones) {
    if (x > left + NEARER && x < right - NEARER && low - NEARER > last) {
      if (top + NEARER < last) {
        all[all.length - 1] = low - NEARER;
      } else {
        all.push(top + NEARER, low - NEARER);
      }
      last = low - NEARER;
    }
  }
  return all;
}
/** Right above something that is in the way, or right below it. */
const edgeOf = (at: number, k: number): number => (k % 2 === 0 ? at - NEARER : at + NEARER);
const isOpen = (others: readonly number[], at: number): boolean => {
  for (let k = 0; k < others.length; k += 2) {
    if (at > (others[k] ?? at) && at < (others[k + 1] ?? at)) {
      return false;
    }
  }
  return true;
};
/**
 * The same for several that go together: the smallest way in which none of them lies on anything. They keep how they lie to
 * each other. Some of them can be out of sight already, so for them only that counts that would go further out.
 */
export function freePlaceFor<One extends Going>(
  all: readonly One[],
  taken: readonly Taken[],
  view: View,
  pane: Pane,
): readonly One[] {
  const [lead] = all;
  if (!lead) {
    return all;
  }
  const clear = clearIn(pane);
  const [first, last] = [
    onBoard(view, pane, [clear.x, clear.y]),
    onBoard(view, pane, [end(clear, 0), end(clear, 1)]),
  ];
  const isAlone = all.length === 1;
  const at: Point = [lead.x, lead.y];
  const zones = zonesFor(all, lead, taken);
  if (isAlone) {
    // Of two places that are equally near, the first one counts. So it always tries them in the same order.
    inOrder(zones);
  } else if (!zones.some((zone) => isNear(zone, at, -NEARER))) {
    // Nothing is in the way of several, and they may be out of sight.
    return all;
  }
  const whole = isAlone ? lead : spanOf(all);
  /** So far before the first of them all of it begins, and so large it is. */
  const [off, long] = [
    [whole.x - lead.x, whole.y - lead.y],
    [whole.wide, whole.high],
  ] as const;
  const hidden = (from: number, way: 0 | 1): number =>
    Math.max(0, first[way] - from - off[way], from + off[way] + long[way] - last[way]);
  const before = isAlone ? [0, 0] : ([0, 1] as const).map((way) => hidden(at[way], way));
  const costOf = (x: number, y: number): number => {
    const [across = 0, down = 0] = before;
    const out = Math.max(0, hidden(x, 0) - across) + Math.max(0, hidden(y, 1) - down);
    return Math.hypot(x - at[0], y - at[1]) + out + (out > 1 ? 40 / view.zoom : 0);
  };
  /** The nearest place where a page is in sight. One that is larger than the window shows its upper left corner there. */
  const seen = (way: 0 | 1): readonly number[] =>
    isAlone ? [Math.max(first[way], Math.min(at[way], last[way] - long[way]))] : [];
  let best = at;
  let least = Number.POSITIVE_INFINITY;
  /** Along one direction: where it is, in sight, and right beside everything else. The nearest ones first. */
  const spots = (way: 0 | 1): readonly number[] => {
    const every = [at[way], ...seen(way)];
    for (const { left, right, top, low } of zones) {
      every.push(way === 0 ? right : low, way === 0 ? left : top);
    }
    const farTo = (one: number): number => Math.abs(one - at[way]);
    const near = every.filter((one) => farTo(one) < least);
    return [...new Set(near)].sort((one, two) => farTo(one) - farTo(two));
  };
  const rows = isAlone ? spots(1) : [at[1]];
  const tryAt = (x: number, near: readonly Zone[]): void => {
    const others = inTheWay(near, x);
    // One alone can also stand as high up as something that isn't in its way. For several, that would be thousands of
    // places, and none of them is better than right above whatever is in the way, or right below it.
    for (const y of isAlone ? rows : [...rows, ...others.map(edgeOf)]) {
      const [beside, above] = [x - at[0], y - at[1]];
      // Squares are enough to say that it's too far, and quicker than how far it really is.
      if (beside * beside + above * above <= least * least + NEARER && isOpen(others, y)) {
        const cost = costOf(x, y);
        [best, least] = cost < least ? [[x, y], cost] : [best, least];
      }
    }
  };
  // Somebody pulls meanwhile, and there can be many pages. Right above or below, there is always room. So that says how far
  // away the best place can be at most, and nothing further away than that counts.
  tryAt(at[0], inOrder(zones.filter(({ left, right }) => left < at[0] && right > at[0])));
  const near = inOrder(zones.filter((zone) => isNear(zone, at, least)));
  for (const x of spots(0)) {
    if (Math.abs(x - at[0]) >= least) {
      break;
    }
    tryAt(x, near);
  }
  return all.map((one) => ({
    ...one,
    ...{ x: best[0] + (one.x - lead.x), y: best[1] + (one.y - lead.y) },
  }));
}
/** So large that all of a board is in sight. */
const EVERYWHERE: Pane = { wide: 1e9, high: 1e9, top: 0, bottom: 0, side: 0 };
/** The same for whoever has no window. Then only how near it is counts. */
export function freeNearFor<One extends Going>(
  all: readonly One[],
  taken: readonly Taken[],
): readonly One[] {
  const [{ x, y } = { x: 0, y: 0 }] = all;
  return freePlaceFor(all, taken, { x, y, zoom: 1 }, EVERYWHERE);
}
export function freeNear(rect: Rect, all: readonly Taken[]): Point {
  const [{ x, y } = rect] = freeNearFor([rect], all);
  return [Math.round(x), Math.round(y)];
}
/** Whether they are so far from each other in this direction. A place right at the gap is one. */
const isApart = (page: Rect, one: Rect, gap: Point, way: 0 | 1): boolean =>
  start(page, way) >= end(one, way) + gap[way] - NEARER ||
  end(page, way) <= start(one, way) - gap[way] + NEARER;
/** Whether a page lies on nothing there, and is far enough from everything. */
export const isFree = (page: Going, all: readonly Taken[]): boolean =>
  all.every((one) => {
    const gap = gapTo(page, one);
    return !gap || isApart(page, one, gap, 0) || isApart(page, one, gap, 1);
  });

/** What is brought clear of the die gets no smaller than this for that. */
const SMALLER = 0.8;
/**
 * `to` finds the view for a part of the window. What would lie below the die goes beside it or above it: to where it
 * stays larger, or else to where it's nearer.
 */
export function avoidDie(
  pane: Pane,
  die: Rect | undefined,
  gap: number,
  to: (part: Pane) => View | undefined,
  isClear: (view: View) => boolean,
): View | undefined {
  const next = to(pane);
  if (!next || !die || die.wide <= 0 || die.high <= 0 || isClear(next)) {
    return next;
  }
  const { wide, high, side } = pane;
  const [beside, above] = [
    to({ ...pane, right: Math.max(pane.right ?? 0, wide - side - die.x + gap) }),
    to({ ...pane, bottom: Math.max(pane.bottom, high - die.y + gap) }),
  ].filter(
    (view): view is View => view !== undefined && view.zoom > next.zoom * SMALLER && isClear(view),
  );
  if (!beside || !above) {
    return beside ?? next;
  }
  const far = ({ x, y }: View): number => Math.hypot(x - next.x, y - next.y);
  const isAsLarge = Math.abs(beside.zoom / above.zoom - 1) < 0.001;
  return (isAsLarge ? far(beside) <= far(above) : beside.zoom > above.zoom) ? beside : above;
}
