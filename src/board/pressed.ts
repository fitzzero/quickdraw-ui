// What somebody means who only presses with a tool, and doesn't pull: the box at that point, or the gap between two
// others, and something that is as large as it is by itself.
import { type Home, homesFor } from "#board/home";
import type { Landing } from "#board/land";
import type { Laid } from "#board/lay";
import type { Pull } from "#board/reading";
import { center, end, type Point, type Rect, start, type Way } from "#board/rect";
import { sizeOf, type Thing } from "#board/thing";
import { around, entryAt, nameIn } from "#bones/address";
import { isUndrawn } from "#bones/names";
import { hasOwnSize, isPart, type Tree } from "#bones/tree";

/** Whoever only presses means that point. It's as if they had pulled something of the right size around it. */
export function pullAround(laid: Laid, [x, y]: Point, thing: Thing, slack: number): Pull {
  const home = homeAround(laid, [x, y]);
  if (!home) {
    const { wide, high } = sizeOf(thing);
    return { from: [x - wide / 2, y - high / 2], to: [x + wide / 2, y + high / 2], slack };
  }
  const beside = roomBeside(home, [x, y]);
  const [room, along] = beside ? [beside, 0 as const] : [home.inner, home.along];
  const { wide, high } = sizeIn(room, along, thing);
  // Near an edge, all of it is still in there. And in a row, it stands beside the others.
  const within = (at: number, long: number, way: Way): number =>
    Math.max(start(room, way), Math.min(at - long / 2, end(room, way) - long));
  const [left, top] = [within(x, wide, 0), within(along === 0 ? center(room, 1) : y, high, 1)];
  return { from: [left, top], to: [left + wide, top + high], slack };
}
/** With less room than this beside a box, nobody means that. */
const NARROW = 40;
/** In a column, whoever presses beside a small box means a row of the two. That's the free room there. */
function roomBeside({ inner, along, kids, gap }: Home, [x, y]: Point): Rect | undefined {
  const [there] = kids.flatMap(({ rect }) =>
    along === 1 && y >= start(rect, 1) && y <= end(rect, 1) ? [rect] : [],
  );
  if (!there) {
    return undefined;
  }
  const isRight = x > end(there, 0);
  const left = isRight ? end(there, 0) + gap : start(inner, 0);
  const right = isRight ? end(inner, 0) : start(there, 0) - gap;
  // Right on that box, neither of them holds the point.
  const isFree = x >= left - gap && x <= right + gap && right - left > NARROW;
  return isFree ? { x: left, y: there.y, wide: right - left, high: there.high } : undefined;
}
/** The innermost box at this point that others can go into. */
const homeAround = (laid: Laid, [x, y]: Point): Home | undefined =>
  homesFor(laid, { x, y, wide: 0, high: 0 }, [x, y], 0)[0];
/**
 * The best place in the box where somebody has pressed, also when it would lie a bit better in the one beside it. And
 * whoever presses right between two others means exactly that.
 */
export function bestAt(laid: Laid, at: Point, landings: readonly Landing[]): Landing | undefined {
  const home = homeAround(laid, at);
  // On top of a page something lies only when somebody asks for that.
  const all = landings.filter(({ how }) => how !== "on top");
  if (!home) {
    return all[0];
  }
  const { along, kids, path } = home;
  const point = at[along];
  const isBetween = kids.every(
    ({ rect }) => point < start(rect, along) || point > end(rect, along),
  );
  const before = kids.filter(({ rect }) => end(rect, along) < point).at(-1)?.path;
  const own = drawnAround(laid.tree, path);
  return (
    (isBetween
      ? all.find((one) => one.how === "inside" && comesAfter(one, path, before))
      : undefined) ??
    all.find(({ box, after }) => drawnAround(after.tree, around(box)) === own) ??
    all[0]
  );
}
/** Whether the new box is right behind that one, or the first one in there. */
function comesAfter({ box, after }: Landing, home: string, before: string | undefined): boolean {
  const names = entryAt(after.tree, home)?.box.inside?.map(({ name }) => name) ?? [];
  const k = names.indexOf(nameIn(box));
  return (
    around(box) === home && names[k - 1] === (before === undefined ? undefined : nameIn(before))
  );
}
/** A row that nobody drew belongs to the box around it. */
function drawnAround(tree: Tree, path: string): string {
  let at = path;
  for (let box = entryAt(tree, at)?.box; box && isUndrawn(box); box = entryAt(tree, at)?.box) {
    at = around(at);
  }
  return at;
}

/** In a row, nothing is higher than that, and a picture gets smaller for it. */
function sizeIn(inner: Rect, along: Way, thing: Thing): Pick<Rect, "wide" | "high"> {
  const { wide, high, isWhole } = sizeOf(thing);
  if (along === 1) {
    return { wide: isWhole ? inner.wide : Math.min(wide, inner.wide), high };
  }
  const isPlain = thing === undefined || isPart(thing);
  const low = isPlain ? inner.high : Math.min(high, inner.high);
  const share = hasOwnSize(thing) || isPlain ? 1 : low / high;
  return { wide: Math.min(wide * share, inner.wide), high: low };
}
