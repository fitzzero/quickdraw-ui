// The arrows on the board: where each of them runs, and which of them one sees. A way counts in pixels of the
// board. So it stays the same while the view moves, and is only looked for again once a box has moved.
import { center, type Rect } from "#board/rect";
import { type Path, piecesOf, routes } from "#board/route";
import { onPane } from "#board/view";
import { around, arrowName } from "#bones/address";
import { type Arrow, isSame } from "#bones/tree";
import { isAwaited, seenOn, seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** An arrow with its way. */
export interface Lead extends Arrow {
  readonly name: string;
  readonly path: Path;
  readonly pieces: readonly Rect[];
  /** The longest of them. Its words stand there. */
  readonly piece: Rect;
}
/** With no more pages than this, one sees all arrows. */
const FEW = 3;
/** From afar the words go first, then the arrows within a page, and last those between two pages. */
const [READABLE, WITHIN, BETWEEN] = [0.3, 0.2, 0.06];

/** The names of the pages where an arrow begins and where it ends. */
const pagesOf = ({ from, to }: Arrow): readonly (string | undefined)[] =>
  [from, to].map((path) => path.split(".")[0]);

/** The last time that nothing was moving: where everything was, and the ways of all arrows. */
const known = new WeakMap<Surface, readonly [was: unknown, all: readonly Lead[]]>();
/**
 * Those that one sees. With many pages, that's only what begins or ends on one of them: the page of what is
 * selected, or else the one below the mouse, or in the middle of the window. A selected arrow always shows.
 */
export function leadsSeen(surface: Surface): readonly Lead[] {
  const { act, copy, sheets, led, picked, below, view, isMoving } = surface;
  const looked =
    surface.sheetNamed((picked ?? below)?.split(".")[0]) ??
    surface.sheetAt([view.x, view.y], Number.POSITIVE_INFINITY);
  const isSeen = (arrow: Arrow): boolean => {
    const pages = pagesOf(arrow);
    const isNear = view.zoom > (pages[0] === pages[1] ? WITHIN : BETWEEN);
    const isHere = sheets.all.length <= FEW || pages.includes(looked?.name);
    return arrowName(arrow) === led || (isNear && isHere);
  };
  // What a hand is about to do counts already, as it does with the boxes.
  const { arrows } = act?.ghosts[0]?.laid.tree ?? copy.shown;
  const now = [arrows, sheets.all.map(({ at, glide }) => [at, glide.part.moves])];
  let [was, leads = []] = known.get(surface) ?? [];
  if (!isSame(was, now)) {
    // While something moves, a hand can't wait for the ways of all of them. So it's only those that one sees, and
    // what begins or ends on the same pages, because that can run beside them.
    const pages = arrows.filter(isSeen).flatMap(pagesOf);
    const near = arrows.filter((arrow) => pagesOf(arrow).some((page) => pages.includes(page)));
    leads = leadsOf(surface, isMoving ? near : arrows);
    if (!isMoving) {
      known.set(surface, [now, leads]);
    }
  }
  return leads.filter(isSeen);
}
function leadsOf(surface: Surface, arrows: readonly Arrow[]): readonly Lead[] {
  const all = surface.sheets.all.flatMap(({ name }) => seenRect(surface, name) ?? []);
  const ends = arrows.flatMap((arrow) => {
    const [from, to] = [standFor(surface, arrow.from), standFor(surface, arrow.to)];
    // One that waits until it opens has no arrows yet. Of two that nobody sees, both can stand for the same box.
    if (!from || !to || (from.path === to.path && arrow.from !== arrow.to)) {
      return [];
    }
    const pages = pagesOf(arrow);
    const sheet = pages[0] === pages[1] && surface.sheetNamed(pages[0]);
    const others = sheet ? seenOn(sheet).map(({ rect }) => rect) : all;
    return [{ arrow, pages, from: from.rect, to: to.rect, others }];
  });
  return routes(ends).map((path, k): Lead => {
    const { arrow } = ends[k] as (typeof ends)[number];
    const pieces = piecesOf(path);
    const piece = pieces.reduce((one, two) =>
      two.wide + two.high > one.wide + one.high ? two : one,
    );
    return { ...arrow, name: arrowName(arrow), path, pieces, piece };
  });
}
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
/** Where something stands on the board, by its name: a box, or an arrow with its longest piece. */
export const seenAt = (surface: Surface, name: string): Rect | undefined =>
  seenRect(surface, name) ?? leadsSeen(surface).find((lead) => lead.name === name)?.piece;
/** Where its words stand in the window: on its longest piece, or above that when they are longer. */
export function wordsOf(
  { view, pane }: Surface,
  { piece, does }: Lead,
  wideOf: (words: string) => number,
): Rect | undefined {
  if (does === "" || view.zoom < READABLE) {
    return undefined;
  }
  const [x, y] = onPane(view, pane, [center(piece, 0), center(piece, 1)]);
  const wide = wideOf(does) + 12;
  const isLonger = piece.high === 0 && wide + 24 > piece.wide * view.zoom;
  return { x: x - wide / 2, y: y - (isLonger ? 21 : 8), wide, high: 16 };
}
