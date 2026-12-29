// Where the boxes around a sketch lie, for whatever it draws beside them. That's where somebody sees them right now, and the
// engine has laid them out as if nothing were scrolled. So all that scrolls around a box counts here, and so does a row that is
// on its way.
import { HERE, type Part, rectOf } from "#engine/given";
import type { Id } from "#engine/list";
import { type Cell, type Cells, scrollerOf } from "#engine/page";
import type { Rect } from "#engine/shape";
import { calledIn, type Host, type Rows, type SketchRoom, type Stage } from "#engine/sketch";
import { isWithin } from "#sketch/seats";

/**
 * Where one sees the boxes around whoever draws in the box with the number `by`. It counts from the corner of that. Without a
 * `stage`, a browser draws the page.
 */
export function rectAmong(
  host: Host,
  stage: Stage | undefined,
  part: Part,
  by: number,
): SketchRoom["rectOf"] {
  const { scope } = part.list.cells[by] as Cell;
  const { rectIn } = host;
  const measured = (way: Way): Rect | undefined => rectIn?.(...(way.at(-1) as Step));
  return (name, id) => {
    const way = wayTo(host, part, scope, name, id);
    if (!way) {
      return undefined;
    }
    const isKnown = stage && (!rectIn || isLaidOut(host, stage, way));
    const see = isKnown ? (one: Way): Rect => seenBy(stage, one) : measured;
    const [rect, own] = [see(way), see([[part, by]])];
    return rect && own && { ...rect, x: rect.x - own.x, y: rect.y - own.y };
  };
}
/** How large a box is that code gives a place, for whoever draws in the box with the number `by`. */
export function sizeAmong(
  host: Host,
  stage: Stage | undefined,
  part: Part,
  by: number,
): SketchRoom["sizeOf"] {
  const { list, isThere } = part;
  const { scope } = list.cells[by] as Cell;
  return (name, id) => {
    const cell = list.cells.find(
      (one) => one.box.placed && calledIn(one) === name && isWithin(list, one.scope, scope),
    );
    const { at = 0, rows } = cell ?? {};
    const row = rows && id !== undefined ? rowIn(host.listAt(part, at), id) : undefined;
    const own = rows ? row && ([row, 0] as const) : ([part, at] as const);
    const rect = cell && own && isThere[at] ? (stage ? rectOf : host.rectIn)?.(...own) : undefined;
    return rect && { wide: rect.wide, high: rect.high };
  };
}

/** The way to a box: each list whose row it stands in, from the outside in, and then the box itself. */
type Way = readonly Step[];
type Step = readonly [part: Part, at: number];
type IsIt = (cell: Cell) => boolean;
/**
 * The way to the box with this name, for whoever draws in this object of `fill`. With an `id`, it's in the row of that item, in
 * whatever list that is. A box that is in none has nothing to do with it. Nothing comes back when it isn't there.
 */
function wayTo(
  host: Host,
  part: Part,
  scope: number,
  name: string,
  id: Id | undefined,
): Way | undefined {
  const { list, isThere } = part;
  const isNamed: IsIt = (one) => calledIn(one) === name;
  const isNear: IsIt = (one) => isWithin(list, one.scope, scope);
  const way = id === undefined ? undefined : wayInRows(host, [part, isNear], isNamed, id);
  const own = list.cells.find(
    (one) => isNamed(one) && isNear(one) && (id === undefined || !one.rows),
  );
  return way ?? (own && isThere[own.at] ? [[part, own.at]] : undefined);
}
function wayInRows(
  host: Host,
  [part, isNear]: readonly [Part, IsIt],
  isNamed: IsIt,
  id: Id,
): Way | undefined {
  for (const list of part.list.cells) {
    const { at, rows } = list;
    if (!rows || !part.isThere[at] || !isNear(list)) {
      continue;
    }
    const [all, own] = [host.listAt(part, at), rows.cells.find(isNamed)];
    const row = own && rowIn(all, id);
    if (own && row?.isThere[own.at]) {
      return [
        [part, at],
        [row, own.at],
      ];
    }
    // Most lists hold no other one with such a box. So nobody goes through their rows for that.
    for (const outer of holds(rows, isNamed) ? (all?.rows ?? []) : []) {
      const way = wayInRows(host, [outer, () => true], isNamed, id);
      if (way) {
        return [[part, at], ...way];
      }
    }
  }
  return undefined;
}
/** Whether a list in these rows has such a box in its own ones, however deep. */
const holds = ({ cells }: Cells, isIt: IsIt): boolean =>
  cells.some(({ rows }) => rows !== undefined && (rows.cells.some(isIt) || holds(rows, isIt)));

/** The rows of a list by the `id` of their items, for as long as none of them comes, goes or moves. */
const known = new WeakMap<Rows["rows"], ReadonlyMap<Id | undefined, Part>>();
/** There can be thousands of them, and a sketch asks in every picture. So nobody goes through all of them each time. */
function rowIn(list: Rows | undefined, id: Id): Part | undefined {
  const { rows = [] } = list ?? {};
  const all = known.get(rows) ?? new Map(rows.map((row) => [list?.idOf(row), row]));
  known.set(rows, all);
  return all.get(id);
}

/** Where one sees a box while the engine draws, from the corner of the part that the way begins in. */
function seenBy(stage: Stage, way: Way): Rect {
  let [x, y] = [0, 0];
  for (const [k, [part, at]] of way.entries()) {
    const [left, top] = seenIn(stage, part, at);
    const { left: across = 0, top: down = 0, glide = HERE } = way[k + 1]?.[0] ?? {};
    x += left + across + glide.x;
    y += top + down + glide.y;
  }
  const [part, at] = way.at(-1) as Step;
  return { ...rectOf(part, at), x, y };
}
function seenIn(stage: Stage, part: Part, at: number): readonly [x: number, y: number] {
  const { list } = part;
  let { x, y } = rectOf(part, at);
  const around = ({ place }: Cell): Cell | undefined => scrollerOf(list, place);
  for (let one = around(list.cells[at] as Cell); one; one = around(one)) {
    const by = stage.scrolledTo(part, one.at);
    // What lies on top without a scroller in it scrolls as a whole, and always down.
    if (one.box.scrolls !== undefined && one.along === 0) {
      x -= by;
    } else {
      y -= by;
    }
  }
  return [x, y];
}
/** Of a long list, the engine only lays out the rows that one sees. Whether all rows on this way are among those. */
const isLaidOut = (host: Host, stage: Stage, way: Way): boolean =>
  way.every(([part, at], k) => {
    const row = way[k + 1]?.[0];
    return !row || !host.listAt(part, at)?.isLong || stage.rowsOf(part, at).includes(row);
  });
