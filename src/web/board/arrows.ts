// The arrows on the board: which of them one sees, and where each of them runs. A way counts in pixels of the board.
// So it stays the same while the view moves, and is only looked for again once a box has moved.
import type { Point, Rect } from "#board/rect";
import { isAcross } from "#board/lanes";
import { rectOf } from "#board/lay";
import { longIn, type Path, piecesOf, route } from "#board/route";
import { sideBySide } from "#board/side-by-side";
import { ALL } from "#board/walk";
import { around, arrowName } from "#bones/address";
import { type Arrow, isSame } from "#bones/tree";
import { isAwaited, seenOn, seenRect, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** An arrow with its way. */
export interface Lead extends Arrow {
  readonly name: string;
  readonly path: Path;
  /** The same when nobody else has to have room beside it. */
  readonly alone: Path;
  readonly pieces: readonly Rect[];
  /** The longest of them. */
  readonly piece: Rect;
  /** No end is on a page of an app. In a back end the arrows are the picture, so one always sees them. */
  readonly isAlways: boolean;
  /** So far from its beginning, and so far before its end, it runs over the page of an app. There it's quiet. */
  readonly quiet: readonly [begin: number, end: number];
}
/** With no more pages than this, one sees all arrows. */
const FEW = 3;
/** From afar the arrows within a page go first, and then those between two pages. */
const [WITHIN, BETWEEN] = [0.2, 0.06];
/** Right beside the edge of its page, an arrow has nothing to be quiet for. */
const SHORT = 24;

/** What one asks about all arrows for each picture, so it's kept: its name, and those of the pages at its ends. */
const facts = new WeakMap<Arrow, { readonly name: string; readonly pages: readonly string[] }>();
function factsOf(arrow: Arrow): { readonly name: string; readonly pages: readonly string[] } {
  const known = facts.get(arrow);
  if (known) {
    return known;
  }
  const pages = [arrow.from, arrow.to].map((path) => path.split(".")[0] ?? path);
  const found = { name: arrowName(arrow), pages };
  facts.set(arrow, found);
  return found;
}
/** The names of the pages where an arrow begins and where it ends. */
export const pagesOf = (arrow: Arrow): readonly string[] => factsOf(arrow).pages;
/** The names of the pages that belong to an app. Another drawing has another list of pages. */
const screens = new WeakMap<Surface["sheets"]["all"], ReadonlySet<string>>();
function screensOn({ sheets: { all } }: Surface): ReadonlySet<string> {
  const known = screens.get(all);
  if (known) {
    return known;
  }
  // One that shows another page is what that one is.
  const isScreen = ({ glide }: Sheet): boolean => glide.goal.page.cells[0]?.box.kind === "screen";
  const found = new Set(all.filter(isScreen).map(({ name }) => name));
  screens.set(all, found);
  return found;
}
/** Says whether neither of its ends is on a page of an app. */
function alwaysOn(surface: Surface): (arrow: Arrow) => boolean {
  const own = screensOn(surface);
  return (arrow) => !pagesOf(arrow).some((page) => own.has(page));
}

// --- which of them one sees

/**
 * How much one sees of an arrow: 1 is all of it, and 0 is nothing. With many pages, that's only what begins or ends
 * on one of them: the page of what is selected, or else the one below the mouse, or in the middle of the window. And
 * what belongs to a back end, what is selected, and what somebody else has just drawn.
 */
export function sharesOn(surface: Surface): (arrow: Arrow) => number {
  const { sheets, led, names, below, view, playing } = surface;
  const own = playing?.looks ?? (names.length > 0 ? names : [below]);
  const some = [...new Set(own.map((one) => one?.split(".")[0]))];
  // As on paper, whoever looks at the whole board in a walk sees how all of it hangs together.
  const showsAll = surface.showsAll || playing?.looks.includes(ALL) === true;
  const found = some.flatMap((name) => surface.sheetNamed(name) ?? []);
  const middle = surface.sheetAt([view.x, view.y], Number.POSITIVE_INFINITY);
  const looked = found.length > 0 ? found : [...(middle ? [middle] : [])];
  const isAlways = alwaysOn(surface);
  return (arrow) => {
    const { name, pages } = factsOf(arrow);
    if (playing?.later.has(name)) {
      return 0;
    }
    if (playing?.news.includes(name)) {
      // That's what this step is about, also from afar.
      return 1;
    }
    const isNear =
      (showsAll && pages[0] !== pages[1]) || view.zoom > (pages[0] === pages[1] ? WITHIN : BETWEEN);
    const isHere = (): boolean =>
      showsAll ||
      sheets.all.length <= FEW ||
      looked.some(({ name: page }) => pages.includes(page)) ||
      isAlways(arrow);
    return name === led || (isNear && isHere()) ? 1 : surface.shareOfNew(name);
  };
}
export function leadsSeen(surface: Surface, shareOf = sharesOn(surface)): readonly Lead[] {
  const isSeen = (arrow: Arrow): boolean => shareOf(arrow) > 0;
  return leadsNow(surface, isSeen).filter(isSeen);
}

// --- where they run

/** Where each page was, and how often something on it had moved. */
type Pages = ReadonlyMap<string, readonly [at: Point, moves: number]>;
interface Known {
  readonly arrows: readonly Arrow[];
  readonly pages: Pages;
  readonly leads: readonly Lead[];
}
/** The last time that nothing was moving, and the last picture in which something was. */
const [rested, last] = [new WeakMap<Surface, Known>(), new WeakMap<Surface, Known>()];

function leadsNow(surface: Surface, isSeen: (arrow: Arrow) => boolean): readonly Lead[] {
  const { showing, copy, sheets, isMoving } = surface;
  // What a hand is about to do counts already, as it does with the boxes.
  const { arrows } = showing?.ghosts[0]?.laid.tree ?? copy.shown;
  const pages: Pages = new Map(
    sheets.all.map(({ name, at, glide }) => [name, [at, glide.part.moves]]),
  );
  // Those of the last picture only count while something moves, because the ones further away are still old there.
  for (const known of [rested.get(surface), isMoving ? last.get(surface) : undefined]) {
    if (known && othersIn(known.pages, pages).size === 0 && isSame(known.arrows, arrows)) {
      return known.leads;
    }
  }
  const before = isMoving ? rested.get(surface) : undefined;
  const leads = before
    ? leadsAround(surface, arrows, before, othersIn(before.pages, pages), isSeen)
    : leadsOf(surface, arrows);
  (isMoving ? last : rested).set(surface, { arrows, pages, leads });
  return leads;
}
/**
 * While something moves, a hand can't wait for the ways of all of them. So it's only those that one sees there, and what
 * begins or ends on the same pages, because that can run beside them. Of these, only what has an end on a page that has
 * moved needs another way, and what that page now lies on.
 */
function leadsAround(
  surface: Surface,
  arrows: readonly Arrow[],
  before: Known,
  moved: ReadonlySet<string>,
  isSeen: (arrow: Arrow) => boolean,
): readonly Lead[] {
  const near = new Set(arrows.filter((one) => isOn(one, moved) && isSeen(one)).flatMap(pagesOf));
  const known = new Map(before.leads.map((lead) => [lead.name, lead]));
  const carried = [...moved].flatMap((name) => seenRect(surface, name) ?? []);
  const wayOf = (one: Arrow): Path | undefined => {
    const way = isOn(one, moved) ? undefined : known.get(factsOf(one).name)?.alone;
    const isCut = way && piecesOf(way).some((it) => carried.some((page) => isAcross(it, page, 1)));
    return isCut ? undefined : way;
  };
  const isStill = (one: Arrow): boolean => !isOn(one, near) && known.has(factsOf(one).name);
  return [
    ...arrows.flatMap((one) => (isStill(one) ? (known.get(factsOf(one).name) ?? []) : [])),
    ...leadsOf(
      surface,
      arrows.filter((one) => !isStill(one)),
      wayOf,
    ),
  ];
}
const isOn = (arrow: Arrow, pages: ReadonlySet<string>): boolean =>
  pagesOf(arrow).some((page) => pages.has(page));
/** The names of the pages that aren't the same in both, or not in the same place. */
function othersIn(before: Pages, now: Pages): ReadonlySet<string> {
  const others = new Set<string>();
  for (const [one, two] of [
    [before, now],
    [now, before],
  ] as const) {
    for (const [name, [[x, y], moves]] of one) {
      const [at, count] = two.get(name) ?? [];
      if (at?.[0] !== x || at[1] !== y || count !== moves) {
        others.add(name);
      }
    }
  }
  return others;
}
function leadsOf(
  surface: Surface,
  arrows: readonly Arrow[],
  wayOf: (arrow: Arrow) => Path | undefined = () => undefined,
): readonly Lead[] {
  // One that opens in a moment isn't in the way yet.
  const rects = new Map(
    surface.sheets.all.flatMap(({ name, at: [x, y], glide: { part } }) =>
      part.isThere[0] ? [[name, { ...rectOf(part, 0), x, y }] as const] : [],
    ),
  );
  const all = [...rects.values()];
  const [boxes, names] = [new Map<string, readonly Rect[]>(), new Map<string, readonly Rect[]>()];
  const always = alwaysOn(surface);
  const ends = arrows.flatMap((arrow) => {
    const [from, to] = [standFor(surface, arrow.from), standFor(surface, arrow.to)];
    // One that waits until it opens has no arrows yet. Of two that nobody sees, both can stand for the same box.
    if (!from || !to || (from.path === to.path && arrow.from !== arrow.to)) {
      return [];
    }
    const pages = pagesOf(arrow);
    const [home = "", goal] = pages;
    const sheet = home === goal ? surface.sheetNamed(home) : undefined;
    const others = sheet ? (boxes.get(home) ?? seenOn(sheet).map(({ rect }) => rect)) : all;
    if (sheet) {
      boxes.set(home, others);
    }
    return [{ arrow, pages, from: from.rect, to: to.rect, others, isAlways: always(arrow) }];
  });
  /** What stands on both pages of an arrow, unless it's one page. Then all of it is known already. */
  const insideOf = (pages: readonly string[]): readonly Rect[] =>
    (pages[0] === pages[1] ? [] : pages).flatMap((name) => {
      const found = names.get(name) ?? namedOn(surface.sheetNamed(name));
      names.set(name, found);
      return found;
    });
  const ways = ends.map(
    (one) => wayOf(one.arrow) ?? route({ ...one, inside: insideOf(one.pages) }),
  );
  return sideBySide(ways, ends).map((path, k): Lead => {
    const { arrow, pages, isAlways } = ends[k] as (typeof ends)[number];
    const alone = ways[k] ?? path;
    const pieces = piecesOf(path);
    const piece = pieces.reduce((one, two) =>
      two.wide + two.high > one.wide + one.high ? two : one,
    );
    const quietOn = (way: Path, page: string | undefined): number => {
      const rect = isAlways ? undefined : rects.get(page ?? "");
      const long = rect ? longIn(way, rect) : 0;
      return long < SHORT ? 0 : long;
    };
    const quiet = [quietOn(path, pages[0]), quietOn([...path].reverse(), pages[1])] as const;
    return { ...arrow, name: factsOf(arrow).name, path, alone, pieces, piece, isAlways, quiet };
  });
}
/** The boxes on a page that hold nothing. Those have their name in the middle, or words. */
const namedOn = (sheet: Sheet | undefined): readonly Rect[] =>
  (sheet ? seenOn(sheet) : [])
    .filter(({ cell: { at, end } }) => end === at + 1)
    .map(({ rect }) => rect);
/** The box itself, or while nobody sees it the nearest one around it. */
function standFor(
  surface: Surface,
  path: string,
): { readonly path: string; readonly rect: Rect } | undefined {
  const rect = seenRect(surface, path);
  if (rect) {
    return { path, rect };
  }
  const isNone = path === "" || isAwaited(surface, path);
  return isNone ? undefined : standFor(surface, around(path));
}
