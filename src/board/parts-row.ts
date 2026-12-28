// Where the parts lie on a board: below the pages, each in a line of its own with all of its looks, and with a heading at the
// first one. One knows them by what they are, so somebody can move them and call that whatever they like. On older boards, they
// lie side by side in one row. That stays as it is, and a new one lies below it.
import { type Moved, now } from "#board/follow";
import { common, end, type Point, type Rect, spanOf } from "#board/rect";
import { clusterRows, type RowCluster, type Size, type Spot, wordsSize } from "#board/rows";
import { BELOW, WORD_X } from "#board/settle";
import { idIn, type Lying, type On } from "#board/several";
import { mostLooks, roomFor, shelvesFor } from "#board/shelf";
import type { Beside, Note } from "#board/wire";
import { isIn } from "#bones/address";
import { pointingInto } from "#bones/edit";
import { isForPages, type Tree } from "#bones/tree";

const PARTS = "Parts";
/** The room between two parts, one below the other. The name of the second one stands in there. */
const [APART, NAME] = [110, 30];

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
/** Puts new parts below that row, one below the other. The first one gets it going, below everything that is on the board. */
export function placesFor(
  tree: Tree,
  spots: readonly Spot[],
  parts: readonly NewPart[],
  newId: () => string,
): Beside {
  const names = new Set(parts.map(({ name }) => name));
  const others = spots.filter(({ key }) => !names.has(key));
  const row = rowOfParts(tree, others);
  const [[x, top], notes] = row ? [below(row), []] : beginning(others, newId);
  const taken = withLooks(tree, others);
  let y = top;
  const places = parts.map(({ name, wide, high }) => {
    const size = { wide: Math.ceil(wide), high: Math.ceil(high) };
    const free = freeFrom({ x, y, ...roomFor(size, looksOf(tree, name, size)) }, taken);
    y = free.y + free.high + APART;
    return [name, [x, free.y] as const] as const;
  });
  return { places: Object.fromEntries(places), ...(notes.length > 0 && { notes }) };
}
const below = ({ pages }: RowCluster): Point => [
  Math.round(Math.min(...pages.map((page) => page.x))),
  Math.ceil(Math.max(...pages.map((page) => end(page, 1)))) + APART,
];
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
/** Further down until nothing is in the way. */
function freeFrom(rect: Rect, others: readonly Rect[]): Rect {
  const [wide, high] = [rect.wide + APART / 2, rect.high + APART / 2];
  const other = others.find((one) => common({ ...rect, y: rect.y - NAME, wide, high }, one) > 0);
  return other ? freeFrom({ ...rect, y: Math.ceil(end(other, 1)) + APART }, others) : rect;
}

/** So many looks a part can have. Each of them is about as large as the part itself. */
function looksOf(tree: Tree, name: string, size: Size): readonly Size[] {
  const box = tree.boxes.find((one) => one.name === name);
  return Array.from({ length: box && isForPages(box) ? mostLooks(box) : 0 }, () => size);
}
/** What each of them takes there, a part with all of its looks. Nobody has given those a place, but they need one. */
function withLooks(tree: Tree, spots: readonly Spot[]): readonly Rect[] {
  const all = spots.map((spot) => ({ ...spot, name: spot.key }));
  const parts = all.map((one) => ({ ...one, looks: looksOf(tree, one.name, one) }));
  const shelves = shelvesFor(parts, all);
  return all.map((one) => spanOf([one, ...(shelves.get(one.name)?.rects ?? [])]));
}
