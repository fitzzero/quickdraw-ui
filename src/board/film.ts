// How one watches somebody draw: which new boxes of a stroke open when, and where the star goes that draws them.
// First a page opens, with all boxes that hold others, so one soon sees what it's going to be. Then comes what is in
// them, in the order in which one reads. It begins quickly and ends softly.
import { type Laid, pathOf, pictureOf, rectOf } from "#board/lay";
import { end, type Point } from "#board/rect";
import { ownMoveOf } from "#board/since";
import { now } from "#board/stroke";
import type { Change } from "#bones/act";
import { isIn, join } from "#bones/address";
import type { Cell } from "#engine/page";

// --- what is new

/** What a stroke did with a box: it added it, or only brought it here. All that is in it came along. */
export interface Mark {
  readonly path: string;
  readonly isNew: boolean;
}
/** By the addresses that they have after the stroke. */
export function marksOf(changes: readonly Change[]): readonly Mark[] {
  let marks: readonly Mark[] = [];
  for (const one of changes) {
    if (one.do === "add") {
      marks = [...marks, { path: join(one.into ?? "", one.box.name), isNew: true }];
    } else if (one.do === "remove") {
      marks = marks.filter(({ path }) => !isIn(path, one.box));
    } else if (one.do === "move" || one.do === "rename") {
      const moved = ownMoveOf({ says: "", done: one, back: [] });
      const [isNew, to] = [isNewAt(marks, one.box), now(one.box, moved)];
      marks = [
        ...marks.map((mark) => ({ ...mark, path: now(mark.path, moved) })),
        { path: to, isNew },
      ];
    }
  }
  return marks;
}
/** The innermost mark around a box says it. */
function isNewAt(marks: readonly Mark[], path: string): boolean {
  const around = marks.filter((mark) => isIn(path, mark.path));
  const long = Math.max(0, ...around.map((mark) => mark.path.length));
  return around.filter((mark) => mark.path.length === long).at(-1)?.isNew === true;
}
/** The numbers of all that is new on a page and that one sees there. Nobody sees a row that nobody drew. */
export function newOn({ page, part }: Laid, marks: readonly Mark[]): readonly number[] {
  if (!marks.some(({ path, isNew }) => isNew && isIn(path, page.screen))) {
    return [];
  }
  return page.cells.flatMap(({ at, isBare }) =>
    part.isThere[at] && !isBare && isNewAt(marks, pathOf(page, at)) ? [at] : [],
  );
}

// --- the film

/** All times are in milliseconds since it began. */
export interface Film {
  /** Which box opens when, one after another. None comes before the one around it. */
  readonly cues: readonly Cue[];
  /** Where the star goes when. It waits for the beginning at the first of these. */
  readonly stops: readonly Stop[];
}
export interface Cue {
  readonly page: string;
  /** The number of the box. */
  readonly at: number;
  readonly time: number;
}
export interface Stop {
  readonly page: string;
  /** On that page. */
  readonly point: Point;
  readonly time: number;
}
export interface Filmed {
  readonly name: string;
  readonly laid: Laid;
  /** The numbers of its new boxes. */
  readonly boxes: readonly number[];
  /** From afar nobody can read what is on it. Then all of it comes at once. */
  readonly isFar?: boolean;
}

/** With few boxes, each one takes about so long. With many it's less, because no page takes longer than that. */
const [EACH, LONGEST] = [95, 2500];
/** The first box is the largest. The others wait so long for it. */
const FIRST = 170;
/** Between two pages, the star has to get from one to the other. */
const BETWEEN = 200;
/** All pages together. */
const WHOLE = 5000;
/** From 0 to 1: how much slower it gets toward the end. */
const SOFT = 0.4;
/** The star is on its way for a moment. So it leaves earlier. */
const AHEAD = 80;
/** So long it pulls a page open. The rest of that goes by itself, and the star turns to the first words. */
const PULLS = 70;

export function filmOf(pages: readonly Filmed[]): Film {
  const all = pages.filter(({ boxes }) => boxes.length > 0);
  const sum = all.reduce((so, page) => so + longOf(page) + BETWEEN, -BETWEEN);
  const quicker = Math.min(1, WHOLE / Math.max(1, sum));
  let began = 0;
  const films = all.map((page) => {
    const long = longOf(page) * quicker;
    const film = filmOn(page, { began, long, gap: BETWEEN * quicker });
    began += long + BETWEEN * quicker;
    return film;
  });
  return {
    cues: films.flatMap(({ cues }) => cues),
    stops: films.flatMap(({ stops }) => stops),
  };
}
const longOf = ({ boxes, isFar = false }: Filmed): number =>
  isFar || boxes.length < 2 ? 0 : LONGEST * (1 - Math.exp((-EACH * boxes.length) / LONGEST));
/** One page of it. It begins at this time, and the star comes there a bit earlier. */
function filmOn(
  { name, laid, boxes }: Filmed,
  { began, gap, long }: { readonly began: number; readonly gap: number; readonly long: number },
): Film {
  const { cells } = laid.page;
  const holds = (at: number): boolean => cells[at]?.holds === true;
  const inOrder = [...boxes.filter(holds), ...boxes.filter((at) => !holds(at))];
  const first = Math.min(FIRST, long / 2);
  const stops: Stop[] = [];
  const goTo = (point: Point, time: number): void => {
    stops.push({ page: name, point, time });
  };
  const cues = inOrder.map((at, k) => {
    const part = boxes.length < 3 ? 1 : (k - 1) / (boxes.length - 2);
    const later = first + (long - first) * (part + SOFT * (part ** 3 - part));
    if (k === 0) {
      // It pulls the first box open, from one corner to the other.
      const { x, y } = rectOf(laid.part, at);
      goTo([x, y], began - gap);
      goTo(endOf(laid, at), began);
    } else if (long > 0 && !holds(at)) {
      const leaves = Math.max(0, later - AHEAD);
      goTo(endOf(laid, at), began + (stops.length === 2 ? Math.min(PULLS, leaves) : leaves));
    }
    return { page: name, at, time: began + (k === 0 ? 0 : later) };
  });
  return { cues, stops };
}
/** Where a hand is that has drawn this: at the lower right corner, or right behind the words. */
function endOf(laid: Laid, at: number): Point {
  const rect = pictureOf(laid, at);
  const { box, holds, look } = laid.page.cells[at] as Cell;
  if (box.kind === "toggle" && !holds) {
    // Its box is as wide as its room, and nobody sees that.
    const words = Math.max(0, ...laid.means.ruler.linesOf(laid.part, at).map(({ wide }) => wide));
    return [rect.x + look.padX + look.lead + words, end(rect, 1)];
  }
  return [end(rect, 0), end(rect, 1)];
}
