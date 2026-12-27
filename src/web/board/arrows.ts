// The arrows on the board: where each of them runs, and which of them one sees. A way counts in pixels of the
// board. So it stays the same while the view moves, and is only looked for again once a box has moved.
import { center, type Rect } from "#board/rect";
import { type Path, piecesOf, routes } from "#board/route";
import { onPane } from "#board/view";
import { around, arrowName } from "#bones/address";
import { isSame } from "#bones/tree";
import { seenOn, seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** An arrow with its way. */
export interface Lead {
  readonly name: string;
  readonly does: string;
  readonly path: Path;
  readonly pieces: readonly Rect[];
  /** The longest of them. Its words stand there. */
  readonly piece: Rect;
  /** The names of the pages where it begins and where it ends. */
  readonly pages: readonly (string | undefined)[];
}
/** With no more pages than this, one sees all arrows. */
const FEW = 3;
/** From afar the words go first, then the arrows within a page, and last those between two pages. */
const [READABLE, WITHIN, BETWEEN] = [0.3, 0.2, 0.06];

const known = new WeakMap<Surface, readonly [made: unknown, leads: readonly Lead[]]>();
/** All of them. What a hand is about to do counts already, as it does with the boxes. */
function leadsOf(surface: Surface): readonly Lead[] {
  const { act, copy, sheets } = surface;
  const { arrows } = act?.ghosts[0]?.laid.tree ?? copy.shown;
  const now = [arrows, sheets.all.map(({ at, glide }) => [...at, glide.part.moves])];
  const [before, leads] = known.get(surface) ?? [];
  if (leads && isSame(before, now)) {
    return leads;
  }
  const all = sheets.all.flatMap(({ name }) => seenRect(surface, name) ?? []);
  const found = arrows.flatMap((arrow) => {
    const [from, to] = [standFor(surface, arrow.from), standFor(surface, arrow.to)];
    // Of two that nobody sees, both can stand for the same box.
    if (!from || !to || (from.path === to.path && arrow.from !== arrow.to)) {
      return [];
    }
    const pages = [from, to].map(({ path }) => path.split(".")[0]);
    const sheet = pages[0] === pages[1] ? surface.sheetNamed(pages[0]) : undefined;
    const others = sheet ? seenOn(sheet).map(({ rect }) => rect) : all;
    return [{ arrow, pages, from: from.rect, to: to.rect, others }];
  });
  const next = routes(found).map((path, k): Lead => {
    const { arrow, pages } = found[k] as (typeof found)[number];
    const pieces = piecesOf(path);
    const piece = pieces.reduce((one, two) =>
      two.wide + two.high > one.wide + one.high ? two : one,
    );
    return { name: arrowName(arrow), does: arrow.does, path, pieces, piece, pages };
  });
  known.set(surface, [now, next]);
  return next;
}
/** The box itself, or while nobody sees it the nearest one around it. */
function standFor(
  surface: Surface,
  path: string,
): { readonly path: string; readonly rect: Rect } | undefined {
  const rect = seenRect(surface, path);
  return rect ? { path, rect } : path ? standFor(surface, around(path)) : undefined;
}
/**
 * Those that one sees. With many pages, that's only what begins or ends on one of them: the page of what is
 * selected, or else the one below the mouse, or in the middle of the window. A selected arrow always shows.
 */
export function leadsSeen(surface: Surface): readonly Lead[] {
  const { sheets, led, picked, below, view } = surface;
  const { name: page } =
    surface.sheetNamed((picked ?? below)?.split(".")[0]) ??
    surface.sheetAt([view.x, view.y], Number.POSITIVE_INFINITY) ??
    {};
  return leadsOf(surface).filter(({ name, pages }) => {
    const isNear = view.zoom > (pages[0] === pages[1] ? WITHIN : BETWEEN);
    const isHere = sheets.all.length <= FEW || pages.includes(page);
    return name === led || (isNear && isHere);
  });
}
/** Where something stands on the board, by its name: a box, or an arrow with its longest piece. */
export const seenAt = (surface: Surface, name: string): Rect | undefined =>
  leadsSeen(surface).find((lead) => lead.name === name)?.piece ?? seenRect(surface, name);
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
