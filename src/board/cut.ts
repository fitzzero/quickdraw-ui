// What a line does that goes right across a box: it cuts the box in two. The smaller part gets a
// size, and the bigger one takes the rest.
import type { Box, Facts } from "#bones/tree";
import { Draft } from "#board/draft";
import { type Home, homeAt, isOpen, slotIn, stateIn } from "#board/home";
import { cellAt, insideOf, isAsTable, type Kid, type Laid, pathOf, rectOf } from "#board/lay";
import { Names } from "#board/names";
import type { Run } from "#board/pair";
import { plainly, type Pull, type Reading } from "#board/reading";
import { center, end, holds, other, type Point, size, start, stretch, type Way } from "#board/rect";
import { emptyRow, goTheWay, handedOver, moveInto } from "#board/row";
import { factsFor, inSteps, sizeIn } from "#board/size";

/** A line across a box. */
interface Line {
  readonly laid: Laid;
  readonly home: Home;
  /** How the two parts follow each other. */
  readonly way: Way;
  /** Where the line is in that direction. */
  readonly at: number;
  readonly slack: number;
  readonly names: Names;
}
/** The changes, and the address of the new part. When both are new, it's the smaller one. */
interface Parts {
  readonly draft: Draft;
  readonly part: string;
}

/** What a line cuts, or nothing when it doesn't go right across a box. */
export function cut(laid: Laid, { from, to, slack }: Pull): Reading | undefined {
  // A line across the screen divides what is above from what is below.
  const way: Way = Math.abs(from[0] - to[0]) > Math.abs(from[1] - to[1]) ? 1 : 0;
  const run = other(way);
  const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const names = new Names(laid.page);
  for (const { at } of [...laid.page.cells].reverse()) {
    const rect = rectOf(laid.part, at);
    // Nobody hits both edges exactly, so three quarters are enough.
    const isAcross = Math.abs(from[run] - to[run]) >= size(rect, run) * 0.75;
    if (isAcross && holds(rect, middle) && isOpen(laid, at)) {
      const line = { laid, home: homeAt(laid, at, way), way, at: middle[way], slack, names };
      const parts = partsOf(line);
      if (parts) {
        return plainly(laid, "cut", parts.draft.changes, parts.part);
      }
    }
  }
  return undefined;
}

function partsOf(line: Line): Parts | undefined {
  const { laid, home, way } = line;
  const { cell } = home;
  // A box that scrolls has no end, so there is nothing to divide. And the columns of a table go through all of its rows.
  const isInOne = way === 0 && (cell.table !== undefined || isAsTable(cell));
  if (Math.min(...sizesOf(line)) < 12 || cell.box.scrolls || isInOne) {
    return undefined;
  }
  const isEmpty = insideOf(laid.page, cell.at).length === 0;
  if (isEmpty && isPartOfRow(line)) {
    return twoOfIt(line);
  }
  if (isEmpty || home.kids.length === 0) {
    return twoInIt(line, isEmpty);
  }
  return home.along === way ? betweenThem(line) : besideThem(line);
}
/** How big both parts are, without the gap between them. */
const sizesOf = ({ home: { inner, gap }, way, at }: Line): readonly [number, number] => [
  at - gap / 2 - start(inner, way),
  end(inner, way) - at - gap / 2,
];
const NAMES = [
  ["Left", "Right"],
  ["Top", "Bottom"],
] as const;
type Side = 0 | 1;
/** A new box beside the others in there. */
const newPart = ({ laid, home, names, way }: Line, side: Side, facts: Facts): Box => ({
  name: names.free(NAMES[way][side]),
  ...stateIn(laid, home),
  ...facts,
});
const REST: Facts = { rest: true };

/**
 * An empty box gets two boxes. In one that only shows nothing in this state, the others go on as they do. So there the
 * two get a row, when they follow each other in another way.
 */
function twoInIt(line: Line, isEmpty: boolean): Parts {
  const { laid, home, way, names } = line;
  const [first, last] = sizesOf(line);
  const small = sizeIn(way, inSteps(Math.min(first, last)));
  const isFirst = first <= last;
  const draft = new Draft();
  if (isEmpty) {
    goTheWay(draft, home, way);
  }
  const hasRow = !isEmpty && home.along !== way;
  const row = { ...emptyRow(names, way), ...REST, ...stateIn(laid, home) };
  const into = hasRow ? draft.add(home.path, row) : home.path;
  const [one = "", two = ""] = ([0, 1] as const).map((side) => {
    const { onlyIn, ...box } = newPart(line, side, isFirst === (side === 0) ? small : REST);
    return draft.add(into, hasRow || onlyIn === undefined ? box : { ...box, onlyIn });
  });
  return { draft, part: isFirst ? one : two };
}

/** Whether the box is a plain part of a row that goes the same way. */
const isPartOfRow = ({ laid, home: { cell }, way }: Line): boolean =>
  cell.up >= 0 && cell.box.kind === undefined && cellAt(laid.page, cell.up).along === way;
/** Then there is one box more in that row, and not one level more. */
function twoOfIt(line: Line): Parts {
  const { laid, way, at, home } = line;
  const { rect, path, gap, cell } = home;
  const { onlyIn } = cell.box;
  const [first, last] = [at - start(rect, way) - gap / 2, end(rect, way) - at - gap / 2];
  // The bigger one takes the rest, if there was a rest to take. In a table, its column has done so.
  const isRest = cell.column?.isRest ?? cell.box.rest === true;
  const draft = new Draft();
  if (!isRest || first <= last) {
    draft.set(path, sizeIn(way, inSteps(first)), isRest ? ["rest"] : []);
  }
  const facts = isRest && first <= last ? REST : sizeIn(way, inSteps(last));
  const box = newPart(line, 1, { ...facts, ...(onlyIn !== undefined && { onlyIn }) });
  return { draft, part: draft.add(pathOf(laid.page, cell.up), box, { after: path }) };
}

/** With boxes on both sides of the line, those on each side get a box together. Otherwise the empty side is new. */
function betweenThem(line: Line): Parts | undefined {
  const { home, way, at } = line;
  const before = home.kids.filter(({ rect }) => center(rect, way) < at);
  const after = home.kids.filter(({ rect }) => center(rect, way) >= at);
  const draft = new Draft();
  if (!isRun(before) || !isRun(after)) {
    const box = newPart(
      line,
      before.length === 0 ? 0 : 1,
      factsOfSide(line, before.at(-1), after[0]),
    );
    return { draft, part: draft.add(home.path, box, before.length === 0 ? "first" : "last") };
  }
  if (before.length === 1 && after.length === 1) {
    return undefined;
  }
  const [one, two] = [together(draft, line, before, 0), together(draft, line, after, 1)];
  return { draft, part: before.length > 1 ? one : two };
}
const isRun = (kids: readonly Kid[]): kids is Run => kids.length > 0;
/** As if somebody had drawn a box over all of that side. */
function factsOfSide({ home, way, at, slack }: Line, before?: Kid, after?: Kid): Facts {
  const { inner, gap } = home;
  const [from, to] = before ? [at + gap / 2, end(inner, way)] : [start(inner, way), at - gap / 2];
  return factsFor(stretch(inner, way, from, to), slotIn(home, before, after), slack);
}
function together(draft: Draft, line: Line, run: Run, side: Side): string {
  if (run.length === 1) {
    return run[0].path;
  }
  const { home, way } = line;
  const box = newPart(line, side, { ...(way === 0 && { row: true }), ...handedOver(run, way) });
  return moveInto(draft, run, home.path, box, { before: run[0].path });
}

/** The boxes in there go the other way. They stay together in the bigger part, and the smaller one is new. */
function besideThem(line: Line): Parts | undefined {
  const { laid, home, way, names } = line;
  const { kids, path, cell, along } = home;
  // Those that aren't shown now would come to stand beside the others.
  if (!isRun(kids) || insideOf(laid.page, cell.at).length > kids.length) {
    return undefined;
  }
  const [first, last] = sizesOf(line);
  const draft = new Draft();
  const box = { ...emptyRow(names, along), ...REST, ...stateIn(laid, home) };
  const all = moveInto(draft, kids, path, box, { before: kids[0].path });
  goTheWay(draft, home, way);
  const small = newPart(line, first <= last ? 0 : 1, sizeIn(way, inSteps(Math.min(first, last))));
  return { draft, part: draft.add(path, small, first <= last ? { before: all } : { after: all }) };
}
