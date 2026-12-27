// How far what one reads in a row has slipped in there. The first message of a chat says who wrote it. When an older one of
// the same person comes in above it, that line goes, and the words below it stand further up in their row than before. So an
// edge of the row can't say whether anything has moved for whoever reads. The words themselves can. A page that holds on to
// what one sees goes by them as well (`src/web/scroller.ts`).
import { isPicture, type Way } from "#bones/place";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";

/** Something that a row shows, and where it is in there, in pixels of the page. */
export interface Thing {
  readonly cell: Cell;
  readonly says: string;
  readonly at: number;
  readonly long: number;
}
/** All that a row shows itself: first what one can read, and then pictures. The rows of a list in it go by themselves. */
export function thingsIn(row: Part, way: Way): readonly Thing[] {
  const { list, isThere, words } = row;
  const [places, sizes] = way === 1 ? [row.y, row.h] : [row.x, row.w];
  const isRead = ({ cell, says }: Thing): boolean => says !== "" && !isPicture(cell.box.kind);
  const all = list.cells
    .filter(({ at, holds, rows }) => isThere[at] && !holds && !rows)
    .map((cell): Thing => {
      const { at } = cell;
      return { cell, says: words[at] ?? "", at: places[at] ?? 0, long: sizes[at] ?? 0 };
    });
  return [...all.filter(isRead), ...all.filter((one) => !isRead(one))];
}

/**
 * How much further into its row stands now what was in there `before`. The first thing says so that is still there. In a row
 * of another list, the same words can stand in another box. What one saw counts first. When nothing of that is left, nothing
 * comes back for a row that holds others: those are what one sees of it.
 */
export function slipOf(
  before: readonly Thing[],
  row: Part,
  way: Way,
  isSeen: (thing: Thing) => boolean,
): number | undefined {
  const still = thingsIn(row, way).flatMap(({ cell, says, at }) => {
    const was =
      before.find((one) => one.cell === cell) ??
      before.find((one) => one.says === says && says !== "");
    return was ? [{ was, by: at - was.at }] : [];
  });
  const seen = still.filter(({ was }) => isSeen(was));
  const all = seen.length > 0 || row.list.cells.some(({ rows }) => rows) ? seen : still;
  return all[0]?.by;
}
