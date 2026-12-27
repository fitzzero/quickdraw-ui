// Where the parts lie on a board: all of them in one row below the pages, with a heading. One knows that row by what lies in
// it, so somebody can move it and call it whatever they like.
import { type Moved, now } from "#board/follow";
import { end, type Point, type Rect } from "#board/rect";
import { clusterRows, type RowCluster, type Size, type Spot, wordsSize } from "#board/rows";
import { BELOW, WORD_X } from "#board/settle";
import { idIn, type Lying, type On } from "#board/several";
import type { Beside, Note } from "#board/wire";
import { isIn } from "#bones/address";
import { pointingInto } from "#bones/edit";
import { isForPages, type Tree } from "#bones/tree";

const PARTS = "Parts";
/** The room between two parts. */
const APART = 90;

const isHeaded = ({ head }: RowCluster): boolean => head?.note?.says.trim() === PARTS;
/** The row in which most of the parts lie, and hardly anything else. The lowest one, if there are several. */
export function rowOfParts(tree: Tree, spots: readonly Spot[]): RowCluster | undefined {
  const boxes = new Map(tree.boxes.map((box) => [box.name, box]));
  const isOne = ({ key }: Spot): boolean => {
    const box = boxes.get(key);
    return box !== undefined && isForPages(box);
  };
  const isUsed = ({ key }: Spot): boolean =>
    pointingInto(tree, key).some(({ box }) => box.same === key);
  const rows = clusterRows(spots).flatMap((row) => {
    const parts = row.pages.filter(isOne);
    const isRow = parts.length * 2 > row.pages.length && parts.some(isUsed);
    return isRow || isHeaded(row) ? [{ row, count: parts.length }] : [];
  });
  const most = Math.max(...rows.map(({ count }) => count));
  return rows.filter(({ count }) => count === most).at(-1)?.row;
}

export interface NewPart extends Size {
  readonly name: string;
}
/** The same for whoever sees the board: `all` is where everything lies. */
export function besideParts(
  { shown, notes }: On,
  all: readonly Lying[],
  parts: readonly NewPart[],
  newId: () => string,
): Beside {
  const spots = all.map(({ name, isWords, ...rect }): Spot => {
    const note = isWords ? notes.get(idIn(name)) : undefined;
    return { key: name, ...rect, ...(note && { note }) };
  });
  return parts.length > 0 ? placesFor(shown, spots, parts, newId) : {};
}
/** What somebody has said at a box stands at the same box in the part now. The same words needn't be there twice. */
export function notesIn({ notes }: Pick<On, "notes">, moved: Moved): readonly Note[] {
  const all = [...notes.values()];
  const isMoved = ({ on = "" }: Note): boolean =>
    [...moved.keys()].some((path) => on !== path && isIn(on, path));
  return all.filter(isMoved).map((note) => {
    const on = now(note.on ?? "", moved);
    const isThere = all.some((one) => one.on === on && one.says === note.says);
    return isThere ? { id: note.id, says: null } : { ...note, on };
  });
}
/** Puts new parts at the end of that row. The first one gets it going, below everything that is on the board. */
export function placesFor(
  tree: Tree,
  spots: readonly Spot[],
  parts: readonly NewPart[],
  newId: () => string,
): Beside {
  const names = new Set(parts.map(({ name }) => name));
  const others = spots.filter(({ key }) => !names.has(key));
  const row = rowOfParts(tree, others);
  const [at, notes] = row ? [endOf(row), []] : beginning(others, newId);
  const band = Math.max(1, ...(row?.pages ?? []).map(({ high }) => high));
  let [x] = at;
  const [, y] = at;
  const places = parts.map(({ name, wide, high }) => {
    x = freeFrom({ x, y, wide, high: Math.min(high, band) }, others);
    const place = [name, [x, y] as const] as const;
    x += Math.ceil(wide) + APART;
    return place;
  });
  return { places: Object.fromEntries(places), ...(notes.length > 0 && { notes }) };
}
const endOf = ({ pages }: RowCluster): Point => {
  const top = Math.min(...pages.map(({ y }) => y));
  return [Math.ceil(Math.max(...pages.map((page) => end(page, 0)))) + APART, Math.round(top)];
};
function beginning(
  others: readonly Spot[],
  newId: () => string,
): readonly [Point, readonly Note[]] {
  // Somebody has taken all parts out of their row, or has only written its heading so far.
  const alone = others.find(({ note }) => note?.says.trim() === PARTS);
  if (alone) {
    return [[Math.ceil(end(alone, 0)) + WORD_X, Math.round(alone.y)], []];
  }
  const pages = others.filter(({ note }) => !note);
  const x = Math.round(Math.min(...pages.map((page) => page.x)));
  const y = Math.ceil(Math.max(...others.map((one) => end(one, 1)))) + BELOW;
  const { wide } = wordsSize(PARTS);
  return [[x, y], [{ id: newId(), says: PARTS, at: [x - WORD_X - wide, y] }]];
}
/** To the right until nothing is in the way. Whatever lies further down makes room by itself. */
function freeFrom(rect: Rect, others: readonly Rect[]): number {
  const other = others.find(
    (one) =>
      rect.x < end(one, 0) + APART / 2 &&
      end(rect, 0) + APART / 2 > one.x &&
      rect.y < end(one, 1) &&
      end(rect, 1) > one.y,
  );
  return other ? freeFrom({ ...rect, x: Math.ceil(end(other, 0)) + APART }, others) : rect.x;
}
