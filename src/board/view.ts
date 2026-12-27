// What the window shows of a board, as three numbers. The view stays where the hand left it. So a new page
// goes where it's in sight, and the view moves only as far as it has to.
import { end, type Point, type Rect, start } from "#board/rect";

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
 * the same one. Something else needn't be so large, and `least` says how wide it has to be.
 */
export function reveal(view: View, pane: Pane, page: Rect, least = LEAST): View {
  const clear = clearIn(pane);
  const { zoom } = view;
  const [wide, high] = [page.wide * zoom, page.high * zoom];
  const best = lookAt(pane, page);
  const isSmall = wide < least && best.zoom > zoom * NOTICED;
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
}
/** Beside another page. Above it, there is its name. */
export const PAGE_GAP: Point = [40, 64];
/** A sentence often stands right above a page. There is still room for the page's name. */
export const WORDS_GAP: Point = [24, 40];
/**
 * No page lies on another one, or on a sentence. So this is the nearest free place to where somebody
 * drew it. How far the view would have to move for it counts as well, so mostly it doesn't.
 */
export function freePlace(page: Rect, all: readonly Taken[], view: View, pane: Pane): Rect {
  const clear = clearIn(pane);
  const [first, last] = [
    onBoard(view, pane, [clear.x, clear.y]),
    onBoard(view, pane, [end(clear, 0), end(clear, 1)]),
  ];
  const size = [page.wide, page.high] as const;
  /**
   * Along one direction: where it was drawn, where it's in sight, and right beside everything else. The nearest
   * ones first.
   */
  const spots = (way: 0 | 1): readonly number[] => {
    const at = start(page, way);
    const seen = Math.max(first[way], Math.min(at, last[way] - size[way]));
    const beside = all.flatMap((one) => [
      end(one, way) + one.gap[way],
      start(one, way) - one.gap[way] - size[way],
    ]);
    return [at, seen, ...beside].sort((one, two) => Math.abs(one - at) - Math.abs(two - at));
  };
  const hidden = (at: Point): number =>
    ([0, 1] as const).reduce<number>(
      (sum, way) => sum + Math.max(0, first[way] - at[way], at[way] + size[way] - last[way]),
      0,
    );
  const costOf = (at: Point): number => {
    const out = hidden(at);
    return Math.hypot(at[0] - page.x, at[1] - page.y) + out + (out > 1 ? 40 / view.zoom : 0);
  };
  let best: Point = [page.x, page.y];
  let least = Number.POSITIVE_INFINITY;
  const [across, down] = [spots(0), spots(1)];
  // Somebody pulls meanwhile, and there can be many pages. So it stops where nothing better can come.
  for (const x of across) {
    if (Math.abs(x - page.x) >= least) {
      break;
    }
    // Whatever is beside this place can't be in the way, however far up or down it goes.
    const others = all.filter((one) => !isApart({ ...page, x }, one, 0));
    for (const y of down) {
      if (Math.max(Math.abs(x - page.x), Math.abs(y - page.y)) >= least) {
        break;
      }
      const cost = costOf([x, y]);
      if (cost < least && others.every((one) => isApart({ ...page, y }, one, 1))) {
        [best, least] = [[x, y], cost];
      }
    }
  }
  return { ...page, x: best[0], y: best[1] };
}
/** So large that all of a board is in sight. */
const EVERYWHERE: Pane = { wide: 1e9, high: 1e9, top: 0, bottom: 0, side: 0 };
/** The same for whoever has no window. Then only how near it is counts. */
export function freeNear(rect: Rect, all: readonly Taken[]): Point {
  const { x, y } = freePlace(rect, all, { x: rect.x, y: rect.y, zoom: 1 }, EVERYWHERE);
  return [Math.round(x), Math.round(y)];
}
/** Whether they are far enough from each other in this direction. A place right at the gap is one. */
const isApart = (page: Rect, one: Taken, way: 0 | 1): boolean =>
  start(page, way) >= end(one, way) + one.gap[way] - 0.01 ||
  end(page, way) <= start(one, way) - one.gap[way] + 0.01;
/** Whether a page lies on nothing there, and is far enough from everything. */
export const isFree = (page: Rect, all: readonly Taken[]): boolean =>
  all.every((one) => isApart(page, one, 0) || isApart(page, one, 1));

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
