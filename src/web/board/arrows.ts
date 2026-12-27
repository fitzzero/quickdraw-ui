// The arrows on the board: which of them one sees, and where each of them runs. A way counts in pixels of the board.
// So it stays the same while the view moves, and is only looked for again once a box has moved.
import type { Point, Rect } from "#board/rect";
import { longIn, type Path, piecesOf } from "#board/route";
import { routes } from "#board/side-by-side";
import { around, arrowName } from "#bones/address";
import { type Arrow, isSame } from "#bones/tree";
import { seenOn, seenRect, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** An arrow with its way. */
export interface Lead extends Arrow {
  readonly name: string;
  readonly path: Path;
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

/** The names of the pages where an arrow begins and where it ends. */
export const pagesOf = ({ from, to }: Pick<Arrow, "from" | "to">): readonly string[] =>
  [from, to].map((path) => path.split(".")[0] ?? path);
/** Says whether neither of its ends is on a page of an app. One that shows another page is what that one is. */
function alwaysOn({ sheets }: Surface): (arrow: Arrow) => boolean {
  const kindOf = ({ glide }: Sheet): string | undefined => glide.goal.page.cells[0]?.box.kind;
  const screens = sheets.all.filter((sheet) => kindOf(sheet) === "screen").map(({ name }) => name);
  const own = new Set(screens);
  return (arrow) => !pagesOf(arrow).some((page) => own.has(page));
}

// --- which of them one sees

/**
 * How much one sees of an arrow: 1 is all of it, and 0 is nothing. With many pages, that's only what begins or ends
 * on one of them: the page of what is selected, or else the one below the mouse, or in the middle of the window. And
 * what belongs to a back end, what is selected, and what somebody else has just drawn.
 */
export function sharesOn(surface: Surface): (arrow: Arrow) => number {
  const { sheets, led, picked, below, view } = surface;
  const looked =
    surface.sheetNamed((picked ?? below)?.split(".")[0]) ??
    surface.sheetAt([view.x, view.y], Number.POSITIVE_INFINITY);
  const isAlways = alwaysOn(surface);
  return (arrow) => {
    const [name, pages] = [arrowName(arrow), pagesOf(arrow)];
    const isNear = view.zoom > (pages[0] === pages[1] ? WITHIN : BETWEEN);
    const isHere = (): boolean =>
      sheets.all.length <= FEW || (looked && pages.includes(looked.name)) || isAlways(arrow);
    return name === led || (isNear && isHere()) ? 1 : surface.shareOfNew(name);
  };
}
export function leadsSeen(surface: Surface): readonly Lead[] {
  const shareOf = sharesOn(surface);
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
  const { act, copy, sheets, isMoving } = surface;
  // What a hand is about to do counts already, as it does with the boxes.
  const { arrows } = act?.ghosts[0]?.laid.tree ?? copy.shown;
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
  let [still, others]: [readonly Lead[], readonly Arrow[]] = [[], arrows];
  if (before) {
    // While something moves, a hand can't wait for the ways of all of them. So it's only those that one sees there,
    // and what begins or ends on the same pages, because that can run beside them.
    const moved = othersIn(before.pages, pages);
    const near = new Set(arrows.filter((one) => isOn(one, moved) && isSeen(one)).flatMap(pagesOf));
    const known = new Map(before.leads.map((lead) => [lead.name, lead]));
    const isStill = (one: Arrow): boolean => !isOn(one, near) && known.has(arrowName(one));
    still = arrows.flatMap((one) => (isStill(one) ? (known.get(arrowName(one)) ?? []) : []));
    others = arrows.filter((one) => !isStill(one));
  }
  const leads = [...still, ...leadsOf(surface, others)];
  (isMoving ? last : rested).set(surface, { arrows, pages, leads });
  return leads;
}
const isOn = (arrow: Arrow, pages: ReadonlySet<string>): boolean =>
  pagesOf(arrow).some((page) => pages.has(page));
/** The names of the pages that aren't the same in both, or not in the same place. */
function othersIn(before: Pages, now: Pages): ReadonlySet<string> {
  const names = [...before.keys(), ...now.keys()];
  return new Set(names.filter((name) => !isSame(before.get(name), now.get(name))));
}
function leadsOf(surface: Surface, arrows: readonly Arrow[]): readonly Lead[] {
  const rects = new Map(
    surface.sheets.all.map(({ name }) => [name, seenRect(surface, name)] as const),
  );
  const all = [...rects.values()].flatMap((rect) => rect ?? []);
  const boxes = new Map<string, readonly Rect[]>();
  const always = alwaysOn(surface);
  const ends = arrows.flatMap((arrow) => {
    const [from, to] = [standFor(surface, arrow.from), standFor(surface, arrow.to)];
    // Of two that nobody sees, both can stand for the same box.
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
  return routes(ends).map((path, k): Lead => {
    const { arrow, pages, isAlways } = ends[k] as (typeof ends)[number];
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
    return { ...arrow, name: arrowName(arrow), path, pieces, piece, isAlways, quiet };
  });
}
/** The box itself, or while nobody sees it the nearest one around it. */
function standFor(
  surface: Surface,
  path: string,
): { readonly path: string; readonly rect: Rect } | undefined {
  const rect = seenRect(surface, path);
  return rect ? { path, rect } : path ? standFor(surface, around(path)) : undefined;
}
