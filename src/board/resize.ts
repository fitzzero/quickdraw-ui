// What pulling an edge of a box says. A size is a number, except at the end of the room: there the box takes
// the rest, or fills the box around it. In a row of a table, a hand pulls the edge of its column, whatever row that is.
import { isPicture, type Way } from "#bones/place";
import { type Cell, scrollsDown } from "#engine/page";
import { again, isSmallCell, standsStill } from "#board/again";
import { columnOf, edgesOf, tellWidth } from "#board/columns";
import { Draft } from "#board/draft";
import { type Home, homeAt, linesOfKids, slotIn } from "#board/home";
import { cellAt, isAsTable, type Kid, type Laid, numberOf } from "#board/lay";
import { type Reading, readingOf } from "#board/reading";
import { end, type Rect, size, start, stretch } from "#board/rect";
import { inSteps, wholeAcross } from "#board/size";

export { columnOf, edgesOf, tellWidth } from "#board/columns";
/** Where the edges of a box are while a hand pulls one or two of them. */
export interface Stretch {
  readonly rect: Rect;
  /** Only these directions count. */
  readonly ways: readonly Way[];
  /** How far off a hand may be, in pixels of the page. */
  readonly slack: number;
  /** In these, somebody means exactly this size: they have typed it, or their hand has clicked into it. Others are round. */
  readonly exact?: readonly Way[];
}
const SIZES = ["wide", "high"] as const;
/** No page is smaller than this, and each has a round size. */
const [PAGE, STEP] = [200, 10];

export function resize(laid: Laid, box: string, pulled: Stretch): Reading | undefined {
  const { ways, slack } = pulled;
  const cell = cellAt(laid.page, numberOf(laid.page, box));
  const draft = new Draft();
  if (cell.up < 0) {
    const round = (pixels: number): number => Math.max(PAGE, Math.round(pixels / STEP) * STEP);
    draft.set(box, Object.fromEntries(ways.map((way) => [SIZES[way], sizeOf(pulled, way, round)])));
    return readingOf(laid, "size", draft.changes, box);
  }
  const column = ways.includes(0) ? columnOf(laid, cell) : undefined;
  if (column) {
    const isAll = column.room !== undefined && pulled.rect.wide > column.room - slack;
    tellWidth(draft, column, isAll ? "rest" : sizeOf(pulled, 0, inSteps));
  }
  // A row is as wide as its table, whatever it says.
  const others = column || isAsTable(cell) ? ways.filter((way) => way === 1) : ways;
  pullBox(draft, laid, cell, box, { ...pulled, ways: others });
  const reading = readingOf(laid, "size", draft.changes, box);
  return reading && column ? { ...reading, rect: edgesIn(reading) } : reading;
}
function pullBox(draft: Draft, laid: Laid, own: Cell, path: string, pulled: Stretch): void {
  const { ways, slack } = pulled;
  const home = homeAt(laid, own.up);
  // What lies on top has no neighbors, so it always gets a number.
  const kid = home.kids.find(({ cell }) => cell.at === own.at);
  for (const way of ways) {
    const isAlong = way === home.along;
    const isFull = kid !== undefined && isWhole(home, kid, way, pulled);
    if (kid && isFull && !isAlong && needsHeight(kid.cell, home.along)) {
      // Without a word, it would stand in the middle. So its size says that it's as high as the row.
      draft.set(path, wholeAcross(home.inner, way));
    } else if (kid && isFull) {
      settleFull(draft, path, home, kid, isAlong, slack);
    } else {
      const keepsRest = Boolean(home.cell.box.wraps);
      const not = isAlong && own.box.rest && !keepsRest ? (["rest"] as const) : [];
      draft.set(path, { [SIZES[way]]: sizeOf(pulled, way, inSteps) }, not);
    }
  }
}
function settleFull(
  draft: Draft,
  path: string,
  home: Home,
  kid: Kid,
  isAlong: boolean,
  slack: number,
): void {
  const still = standsStill(kid, slotIn(home), slack);
  const stand = isAlong ? still : ({ ...still, across: "fill", isFull: true } as const);
  const keepsSize = !isAlong && Boolean(home.cell.box.wraps);
  draft.settle(
    path,
    kid.box,
    again(kid, home.along, stand, isAlong || kid.box.rest === true, keepsSize),
  );
}
const edgesIn = ({ after, box }: Reading): Rect => edgesOf(after, numberOf(after.page, box));
function sizeOf({ rect, exact }: Stretch, way: Way, round: (pixels: number) => number): number {
  const pixels = size(rect, way);
  return exact?.includes(way) ? Math.max(1, Math.round(pixels)) : round(pixels);
}
/**
 * Whether only its size can say that it's as high as its row. A picture without one fills that anyway, unless
 * it stands in the middle of the row: the word for that means both directions.
 */
const needsHeight = (cell: Cell, along: Way): boolean =>
  isSmallCell(cell, along) && (!isPicture(cell.box.kind) || cell.sits[0] === "middle");
/** The edge that a hand can pull in one direction. */
export interface Grip {
  readonly way: Way;
  /** It's the right or the lower one. At the far end of its room, a box grows to the other side. */
  readonly isEnd: boolean;
  /** So far it goes for each pixel that the box gets larger. In the middle, a box grows to both sides. */
  readonly share: number;
}
/** Which edges of a box move when it gets another size. */
export function gripsOf(laid: Laid, box: string): readonly Grip[] {
  const cell = cellAt(laid.page, numberOf(laid.page, box));
  const rect = edgesOf(laid, cell.at);
  return (isAsTable(cell) ? ([1] as const) : ([0, 1] as const)).map((way) => {
    // Smaller, because one that takes the rest can't get any larger.
    const by = size(rect, way) > TRIED * 3 ? -TRIED : TRIED;
    const [first, last] = [start(rect, way), end(rect, way)];
    const drawn = stretch(rect, way, first, last + by);
    const after = resize(laid, box, { rect: drawn, ways: [way], slack: 0 })?.rect ?? drawn;
    const [before, behind] = [start(after, way) - first, end(after, way) - last].map(Math.abs) as [
      number,
      number,
    ];
    const isEnd = behind > before - 1;
    const share = (isEnd ? behind : before) / Math.max(1, before + behind);
    return { way, isEnd, share: share || 1 };
  });
}
/** So many pixels show which way a box goes. */
const TRIED = 24;
/** Whether it gets as big as its room. */
function isWhole(home: Home, kid: Kid, way: Way, { rect, slack }: Stretch): boolean {
  const room = roomFor(home, kid, way);
  return room !== undefined && size(rect, way) > room - slack;
}
/** All the room that there is for a box: across, all of it, and along, what the others leave. */
export function roomFor(home: Home, kid: Kid, way: Way): number | undefined {
  const room = size(home.inner, way);
  if (home.cell.wraps) {
    if (way === 0) {
      return home.isEndless ? undefined : room;
    }
    if (home.canGrow || scrollsDown(home.cell) || linesOfKids(home.kids).length > 1) {
      return undefined;
    }
    return room;
  }
  if (way !== home.along) {
    // Where the box around only gets as wide as this one, there is no room that it could fill.
    return home.canGrow ? undefined : room;
  }
  const others = home.kids.filter((one) => one !== kid);
  const isFree = !home.isEndless && !others.some(({ box }) => box.rest);
  return isFree
    ? room - others.reduce((sum, one) => sum + size(one.rect, way) + home.gap, 0)
    : undefined;
}
