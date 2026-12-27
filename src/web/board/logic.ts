// Where one sees how a row or a column works. Beside each box in it stands a line: below those of a row, and at the right of
// those in a column. That's between the boxes and the ring of what is around them, so there's room for it at every zoom. The
// pen and the hand ask the same functions.
import { labelOf, type Lettering, linesOn } from "#board/labels";
import type { Laid } from "#board/lay";
import { common, end, other, type Point, type Rect, size, start, type Way } from "#board/rect";
import { onPane } from "#board/view";
import { type One, type Span, type Why, whyIn } from "#board/why";
import { speaks } from "#bones/tree";
import type { Cell } from "#engine/page";
import { measureOf } from "#web/board/paint";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** From further away nobody could read it. And a row that is shorter than this in the window has no room for it. */
const [FAR, SHORT] = [0.6, 90];
/** So thick the lines are with all that belongs to them, in pixels of the window. */
export const THICK = 7;

/** What is to be said about a row or a column. */
interface Said {
  readonly why: Why;
  /** The boxes that can have a line. Beside one that is too small for its words, that would run over those. */
  readonly free: ReadonlySet<One>;
  /** The boxes whose names stand where one sees the lines, or the room between the boxes. */
  readonly names: readonly Cell[];
}
/** How the row works that is selected, or in which something is. */
export interface Logic extends Said {
  readonly sheet: Sheet;
  /** The page as it's meant here: as it's drawn, or as one sees it right now. */
  readonly laid: Laid;
  readonly axes: Axes;
}
/** From the pixels of a page to those of the window: how far along a row or a column, and how far across it. */
export class Axes {
  readonly way: Way;
  readonly zoom: number;
  private readonly from: Point;
  constructor({ view, pane }: Pick<Surface, "view" | "pane">, at: Point, way: Way) {
    [this.way, this.zoom, this.from] = [way, view.zoom, onPane(view, pane, at)];
  }
  along(at: number): number {
    return this.from[this.way] + at * this.zoom;
  }
  across(at: number): number {
    return this.from[other(this.way)] + at * this.zoom;
  }
}

/**
 * What one sees of that now. It goes along with whatever is on its way, and whoever carries a box over a row sees how it
 * works there. But not while somebody makes something.
 */
export function logicOn(surface: Surface): Logic | undefined {
  const { act, picked, tools } = surface;
  const ghost = tools.now.does === "select" ? act?.ghosts.find(({ box }) => box) : undefined;
  const path = ghost?.box ?? (act ? undefined : picked);
  const sheet = surface.sheetNamed(ghost?.page ?? path?.split(".")[0]);
  if (path === undefined || !sheet) {
    return undefined;
  }
  const { glide } = sheet;
  const laid = { ...glide.goal, part: glide.part };
  return logicIn(surface, sheet, laid, ghost ? path : glide.pathOf(path));
}
export function logicIn(
  surface: Surface,
  sheet: Sheet,
  laid: Laid,
  path: string,
): Logic | undefined {
  const { zoom } = surface.view;
  const said = zoom < FAR ? undefined : saidOn(surface, laid, path);
  const { home } = said?.why ?? {};
  if (!said || !home || size(home.rect, home.along) * zoom < SHORT) {
    return undefined;
  }
  return { ...said, sheet, laid, axes: new Axes(surface, sheet.at, home.along) };
}

interface Known {
  readonly path: string;
  readonly zoom: number;
  readonly moves: number;
  readonly said: Said | undefined;
}
const known = new WeakMap<Laid["part"], Known>();
/** While somebody only pushes the board, all of that stays the same. So it's worked out once. */
function saidOn({ view, looks }: Surface, laid: Laid, path: string): Said | undefined {
  const { part } = laid;
  const { zoom } = view;
  const before = known.get(part);
  if (before?.path === path && before.zoom === zoom && before.moves === part.moves) {
    return before.said;
  }
  const why = whyIn(laid, path);
  const said = why && {
    ...{ why, free: new Set(why.ones.filter((one) => isFree(laid, why, one, zoom))) },
    names: namesNear(laid, why, measureOf(looks, zoom).lettering),
  };
  known.set(part, { path, zoom, moves: part.moves, said });
  return said;
}
/** Where the boxes in it end across the way in which they follow each other. Their lines stand there. */
export const edgeOf = ({ ones, home }: Why): number =>
  Math.max(...ones.map(({ kid }) => end(kid.rect, other(home.along))));
/** The place for their lines on the page, for so much of the row and as thick as they are. */
function bandOf(why: Why, { from, to }: Span, zoom: number): Rect {
  const [edge, thick] = [edgeOf(why), THICK / zoom];
  return why.home.along === 0
    ? { x: from, y: edge, wide: to - from, high: thick }
    : { x: edge, y: from, wide: thick, high: to - from };
}
function isFree({ page, part, means }: Laid, why: Why, one: One, zoom: number): boolean {
  const band = bandOf(why, one, zoom);
  const { at, end: last } = one.kid.cell;
  return page.cells.slice(at, last).every((cell) => {
    const isWords = part.isThere[cell.at] === true && speaks(cell.box.kind) && !cell.holds;
    const lines = isWords ? linesOn(part, cell, means.ruler.linesOf(part, cell.at)) : [];
    return lines.every((line) => common(line, band) === 0);
  });
}
function namesNear({ page, part }: Laid, why: Why, lettering: Lettering): readonly Cell[] {
  const { home, ones } = why;
  const kids = new Set(home.along === 1 ? ones.map(({ kid }) => kid.cell.at) : []);
  const band = bandOf(why, { from: ones[0]?.from ?? 0, to: ones.at(-1)?.to ?? 0 }, lettering.zoom);
  const { line } = lettering.letters;
  return page.cells.filter((cell) => {
    const { at } = cell;
    // A name stands on the upper edge of its box, or right below it. All others are nowhere near.
    const top = part.y[at] ?? 0;
    const isNear = top > band.y - line * 2 && top < band.y + band.high + line;
    if (at === home.cell.at || (!isNear && !kids.has(at))) {
      return false;
    }
    const label = labelOf(part, cell, lettering);
    return label !== undefined && (kids.has(at) || common(label.rect, band) > 0);
  });
}
/** At which height a box stands in the row, or how far from the left in a column. One that fills it stands nowhere. */
export function levelOf({ kid: { cell, rect } }: One, across: Way): number | undefined {
  const sits = cell.sits[across];
  switch (sits) {
    case "middle":
      return start(rect, across) + size(rect, across) / 2;
    case "end":
      return end(rect, across);
    default:
      // In a column, everything stands at the left as long as nobody says something else.
      return across === 1 && sits === "start" ? start(rect, across) : undefined;
  }
}
