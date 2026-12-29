// Where somebody is on a board: what they have just drawn, or what their hand is about. An agent has no hand to
// speak of, so only its strokes say where it is. And the view in which one sees that.
export { knownHand } from "#board/check";
import { now as addressNow } from "#board/follow";
import { common, end, meet, type Point, type Rect, spanOf } from "#board/rect";
import { avoidDie, clearIn, lookAt, onPane, type Pane, rectOnPane, type View } from "#board/view";
import type { Hand, Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import { around, arrowName, arrowNow, join, nameIn } from "#bones/address";
import type { Arrow } from "#bones/tree";

/** Pages and sentences, by the names that `arrange` has for them, or a point of the empty board. */
export type Where = readonly string[] | { readonly point: Point };

/** Somebody and their agent have the same `id`, but they are two. */
export const keyOf = ({ id, isAgent }: Who): string => (isAgent ? `agent of ${id}` : id);
const pageOf = (path: string): string => path.split(".")[0] ?? path;
/** The name of a sentence, beside those of pages. */
const wordsOf = (id: string): string => `"${id}`;

// --- from a stroke

/** A page or a sentence after a stroke, and where it lay before that, if it was there. */
export interface Lying {
  readonly rect: Rect;
  readonly before?: Point | undefined;
}
/**
 * What a stroke is about, by the names that all of it has afterwards. Whatever only made room for that isn't among
 * them, such as the rows below a new one. What was deleted is nowhere.
 */
export function touchedBy(
  { changes, beside = {} }: Pick<Stroke, "changes" | "beside">,
  find: (name: string) => Lying | undefined,
): readonly string[] {
  const { places = {}, notes = [] } = beside;
  if (Object.values(places).includes(null)) {
    // A hand has deleted a page. Others can have got parts of it, but nobody sees a difference there.
    return [];
  }
  const own = new Set(pagesIn(changes));
  for (const { on } of notes) {
    if (on !== undefined) {
      own.add(pageOf(on));
    }
  }
  const sentences = notes.flatMap(({ id, at, says }) => (at && says !== null ? [wordsOf(id)] : []));
  const put = [...Object.keys(places), ...sentences];
  for (const name of put) {
    const { rect, before } = find(name) ?? {};
    if (rect && (!before || Math.abs(before[0] - rect.x) >= 1)) {
      own.add(name);
    }
  }
  if (own.size === 0) {
    return put;
  }
  const rects = [...own].flatMap((name) => find(name)?.rect ?? []);
  const isInRow = (one: Rect | undefined): boolean =>
    one !== undefined &&
    rects.some((other) => meet(one, other, 1) >= Math.min(one.high, other.high) / 2);
  // The first page of a new row often only went down, and still it's one of them.
  return [...own, ...put.filter((name) => !own.has(name) && isInRow(find(name)?.rect))];
}
/** The pages that changes are about, by the names that they have after the last one. */
export function pagesIn(changes: readonly Change[]): readonly string[] {
  const pages = new Set<string>();
  for (const one of changes) {
    if ("arrow" in one) {
      pages.add(pageOf(one.arrow.from)).add(pageOf(one.arrow.to));
      continue;
    }
    const [was, now] = [one.do === "add" ? undefined : one.box, addressAfter(one)];
    if (was !== undefined && (was === now || was.includes("."))) {
      pages.add(pageOf(was));
    } else if (was !== undefined) {
      pages.delete(was);
    }
    if (now !== undefined) {
      pages.add(pageOf(now));
    }
  }
  return [...pages];
}
/** The arrows that changes have drawn, by the names that these have after the last one. */
export function arrowsIn(changes: readonly Change[]): readonly string[] {
  let names: readonly string[] = [];
  for (const one of changes) {
    if ("arrow" in one) {
      const others = names.filter((name) => name !== arrowName(one.arrow));
      names = one.do === "connect" ? [...others, arrowName(one.arrow)] : others;
    } else if (one.do !== "add") {
      const moved = new Map([[one.box, addressAfter(one) ?? one.box]]);
      names = names.map((name) => arrowNow(name, (path) => addressNow(path, moved)));
    }
  }
  return names;
}
/** Where the box of a change is after it. One that is gone is nowhere. */
function addressAfter(one: Exclude<Change, { readonly arrow: Arrow }>): string | undefined {
  switch (one.do) {
    case "add":
      return join(one.into ?? "", one.box.name);
    case "move":
      return join(one.into ?? around(one.box), nameIn(one.box));
    case "rename":
      return join(around(one.box), one.name);
    case "remove":
      return undefined;
    default:
      return one.box;
  }
}

// --- from a hand

/** What a hand is about. Nothing comes back when it says nothing about that, as when an agent thinks. */
export function whereIs(
  { at, box, does }: Hand,
  pageAt: (at: Point) => string | undefined,
): Where | undefined {
  // Whoever types has left the mouse somewhere.
  const below = at && does !== "types" ? pageAt(at) : undefined;
  const page = below ?? (box === undefined ? undefined : pageOf(box));
  return page === undefined ? at && { point: at } : [page];
}
export const isSameWhere = (one: Where | undefined, two: Where | undefined): boolean =>
  JSON.stringify(one) === JSON.stringify(two);

// --- the view

/** So much room is left around it, as a part of its size. */
const ROOM = 0.04;
/** Below this zoom nobody can read a page. But it has to get noticeably larger, or nothing moves. */
const [READABLE, NOTICED] = [1 / 3, 1.25];
/** So far away from the edge a point is in sight. */
const NEAR = 48;
const DIE_GAP = 12;

/** The view in which one sees all of this. Mostly it's the same one, and then nothing moves. */
export function watch(view: View, pane: Pane, rects: readonly Rect[], die?: Rect): View {
  if (rects.length === 0) {
    return view;
  }
  const all = spanOf(rects);
  const by = Math.max(all.wide, all.high) * ROOM;
  const padded = { x: all.x - by, y: all.y - by, wide: all.wide + by * 2, high: all.high + by * 2 };
  const hitsDie = (at: View): boolean =>
    Boolean(
      die &&
      die.wide > 0 &&
      die.high > 0 &&
      rects.some((rect) => common(rectOnPane(at, pane, rect), die) > 0),
    );
  const best = avoidDie(
    pane,
    die,
    DIE_GAP,
    (part) => lookAt(part, padded),
    (at) => !hitsDie(at),
  ) as View;
  const isSmall = view.zoom < READABLE && best.zoom > view.zoom * NOTICED;
  return (isSmall || !isSeen(all, view, pane) || hitsDie(view)) && !isAlike(best, view)
    ? best
    : view;
}
/** The same for a point: only as far as it takes, and from as far away as before. */
export function watchPoint(view: View, pane: Pane, point: Point, die?: Rect): View {
  const clear = clearIn(pane);
  const [x, y] = onPane(view, pane, point);
  const outside = (at: number, from: number, to: number): number => {
    const near = Math.min(NEAR, (to - from) / 2);
    return at - Math.max(from + near, Math.min(at, to - near));
  };
  let across = outside(x, clear.x, end(clear, 0));
  let down = outside(y, clear.y, end(clear, 1));
  if (die && die.wide > 0 && die.high > 0) {
    const [nx, ny] = [x - across, y - down];
    const inDie =
      nx > die.x - NEAR && nx < end(die, 0) + NEAR && ny > die.y - NEAR && ny < end(die, 1) + NEAR;
    if (inDie) {
      const beside = x - Math.max(clear.x + NEAR, die.x - NEAR);
      const above = y - Math.max(clear.y + NEAR, die.y - NEAR);
      [across, down] =
        Math.hypot(beside, down) <= Math.hypot(across, above) ? [beside, down] : [across, above];
    }
  }
  const isIn = Math.abs(across) < 1 && Math.abs(down) < 1;
  return isIn ? view : { ...view, x: view.x + across / view.zoom, y: view.y + down / view.zoom };
}
function isSeen(all: Rect, view: View, pane: Pane): boolean {
  const clear = clearIn(pane);
  const [left, top] = onPane(view, pane, [all.x, all.y]);
  const [right, bottom] = onPane(view, pane, [end(all, 0), end(all, 1)]);
  return (
    left > clear.x - 1 &&
    top > clear.y - 1 &&
    right < end(clear, 0) + 1 &&
    bottom < end(clear, 1) + 1
  );
}
/** Nobody would see the difference. */
export const isAlike = (one: View, two: View): boolean =>
  Math.hypot(one.x - two.x, one.y - two.y) * two.zoom < 2 &&
  Math.abs(one.zoom / two.zoom - 1) < 0.01;
