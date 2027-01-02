// Where the lists of a page are on the screen right now, and where in them something begins. Rows only move the way that
// their list goes. So a place is one number here, in pixels of the screen.
import type { Way } from "#bones/place";
import type { Columns } from "#engine/columns";
import { type Scene, standsIn, startsIn, type View, viewsIn } from "#engine/frame";
import type { Part } from "#engine/given";
import type { List } from "#engine/list";
import { type Cell, sharesBox, isInHanging } from "#engine/page";
import { columnsAt } from "#engine/widths";

/** What one has to know about a page for that. */
export interface Lists extends Pick<Scene, "scrolledTo"> {
  readonly listAt: (part: Part, at: number) => List | undefined;
}
/** Where something begins, and how long it is. */
export interface Place {
  readonly at: number;
  readonly long: number;
}
/** A list as one sees it at one moment. */
export interface Sight {
  readonly list: List;
  /** What it's in: the page, or a row of another list. And its own box in there. */
  readonly part: Part;
  readonly cell: Cell;
  readonly isInRow: boolean;
  readonly way: Way;
  /** What one sees of it: from here to there. */
  readonly from: number;
  readonly to: number;
  /** Where that part begins, and in it the box around the list. In what opens at its end, all hangs at the end of that box. */
  readonly start: number;
  readonly home: number;
  /** The columns of the table around it, if there is one. As long as nothing about them is new, they're the same ones. */
  readonly columns: Columns | undefined;
  /** How far all of that is scrolled. */
  readonly scrolled: number;
  /** Where a row belongs. `before` says how many pixels of the page are before it in the list, if it isn't laid out like that. */
  readonly placeOf: (row: Part, before?: number) => Place;
}
/** Whether one sees anything of a place. */
export const isIn = ({ from, to }: Pick<Sight, "from" | "to">, { at, long }: Place): boolean =>
  Math.max(at, from) < Math.min(at + long, to);

/** All lists that stand in the same box as this one, in their order, also those that are empty. */
export const listsBeside = ({ listAt }: Lists, { part, cell }: Sight): readonly List[] =>
  part.list.cells
    .filter((one) => one.rows && sharesBox(one, cell))
    .flatMap(({ at }) => listAt(part, at) ?? []);

/**
 * All lists that are there, and those that stand in the same box come together. The ones in a row come after the one that
 * it's in, and go along with where one sees it.
 */
export function* sightsIn(
  lists: Lists,
  part: Part,
  view: View,
  isInRow = false,
): Generator<readonly Sight[]> {
  const views = viewsIn(part, view, lists);
  const all = part.list.cells.flatMap((cell): readonly Sight[] => {
    const list = part.isThere[cell.at] ? lists.listAt(part, cell.at) : undefined;
    return list ? [{ ...sightOf(list, part, cell, views), isInRow }] : [];
  });
  for (const one of all) {
    const box = all.filter(({ cell }) => sharesBox(one.cell, cell));
    if (box[0] === one) {
      yield box;
    }
  }
  for (const { list, cell } of all) {
    const around = views[cell.place] ?? view;
    for (const row of hasLists(list) ? list.rows : []) {
      const [x, y] = standsIn(row, part, cell, around);
      yield* sightsIn(lists, row, { ...around, x, y }, true);
    }
  }
}
const hasLists = ({ cells }: List): boolean => cells.cells.some(({ rows }) => rows);

function sightOf(
  list: List,
  part: Part,
  cell: Cell,
  views: readonly View[],
): Omit<Sight, "isInRow"> {
  const { at, up, place } = cell;
  const way: Way = cell.box.wraps ? 1 : cell.along;
  const around = views[place] as View;
  const { clip, scale } = around;
  const spanOf = (box: number, along: Way): Place => {
    const { x, y } = views[part.list.cells[box]?.place ?? 0] ?? around;
    const [corner, start, size] = along === 0 ? [x, part.x, part.w] : [y, part.y, part.h];
    return { at: corner + (start[box] ?? 0) * scale, long: (size[box] ?? 0) * scale };
  };
  const across = { from: clip.left, to: clip.right };
  const down = { from: clip.top, to: clip.bottom };
  // One that lies beside what one sees is out of sight altogether.
  const isSeen = way === 1 ? isIn(across, spanOf(at, 0)) : isIn(down, spanOf(at, 1));
  const [corner, starts, box] = [spanOf(at, way).at, startsIn(cell), spanOf(up, way)];
  const home = isInHanging(part.list, cell) ? box.at + box.long : box.at;
  const [page = around] = views;
  return {
    ...{ list, part, cell, way, home, start: spanOf(0, way).at, columns: columnsAt(part, at) },
    scrolled: way === 1 ? page.y - around.y : page.x - around.x,
    ...(isSeen ? (way === 1 ? down : across) : { from: 0, to: 0 }),
    placeOf: ({ left, top, w, h }, before = way === 1 ? top : left) => ({
      at: starts(corner + before * scale, around),
      // Nobody has laid out some rows of a long list so far. There, all of them are equally high.
      long: ((way === 1 ? h[0] : w[0]) ?? list.pitch) * scale,
    }),
  };
}
