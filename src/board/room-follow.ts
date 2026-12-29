// Following pins across a room's kept strokes, and summarizing strokes whose steps are many.
export { sizeBefore, undoingOf } from "#board/undoing";
export { forgetOld, letGo, weightOf, weightOfKept } from "#board/weight";
import type { HistoryEntry } from "#board/beside";
import { topmost } from "#board/follow";
import { onePageGone } from "#board/gone";
import { type BoardSize, MAX_BOARD_LETTERS } from "#board/limits";
import type { Kept } from "#board/room";
import { followStep, type Moved, type Spot } from "#board/stroke";
import { weightBefore, weightOfStroke } from "#board/weight";
import type { Beside, MovedStroke, Start, Stroke } from "#board/wire";
import { entryAt } from "#bones/address";
import type { Tree } from "#bones/tree";

export type { Tree };

/** What a room itself keeps of a stroke. */
export interface Own extends Kept {
  /** How large the board was before it. */
  readonly size: BoardSize;
  /** What `before` takes in memory as long as it's there, and what all the rest does, both in bytes. */
  readonly keeps: number;
  readonly takes: number;
}

/** The boxes that a stroke has moved. */
export interface MovedBy extends Pick<Stroke, "n" | "page"> {
  readonly moved: Moved;
}

export function keptOf(
  stroke: Stroke,
  { before, size }: Required<Pick<Own, "before" | "size">>,
  { tree: after, did, moved }: Pick<HistoryEntry, "did" | "moved"> & { readonly tree: Tree },
  besideBack?: Beside,
): Own {
  const says = stroke.undoes === undefined ? onePageGone(before, after, did) : undefined;
  return {
    stroke,
    did,
    ...(says && { says }),
    moved: topmost(moved),
    before,
    ...(besideBack && { besideBack }),
    size,
    keeps: weightBefore(before, after, moved),
    takes: weightOfStroke(did, besideBack),
  };
}

export function followInRoom(
  tree: Tree,
  priorMoved: readonly MovedBy[],
  kept: readonly Kept[],
  spot: Spot | string,
  n: number,
): Spot {
  let here: Spot = typeof spot === "string" ? { on: spot } : spot;
  for (const one of priorMoved) {
    if (one.n > n) {
      here = followStep(here, one.moved);
    }
  }
  for (const one of kept) {
    if (one.stroke.n > n) {
      here = followStep(here, {
        id: one.stroke.id,
        ...(one.stroke.undoes !== undefined && { undoes: one.stroke.undoes }),
        did: one.did,
        moved: one.moved,
      });
    }
  }
  return "on" in here && !entryAt(tree, here.on) ? { box: here.on, part: "" } : here;
}

/** What a board has stored of that, from `since` on. */
export const movedIn = ({ n: last, moved = [] }: Start, since: number): MovedBy[] =>
  moved
    .filter(({ n }) => n > since && n <= last)
    .map(({ moved: boxes, ...one }) => ({ ...one, moved: topmost(new Map(Object.entries(boxes))) }))
    .filter(({ moved: boxes }) => boxes.size > 0);

/**
 * And what it says to whoever comes: the last strokes, as far as they fit into so many letters. A page that comes back from
 * before `since` can't follow, so it reads the board anew.
 */
export function movedSaid(
  strokes: readonly MovedBy[],
  since: number,
  most = MAX_BOARD_LETTERS,
): Pick<Start, "since" | "moved"> {
  const said: MovedStroke[] = [];
  let letters = 0;
  for (const { n, page, moved } of [...strokes].reverse()) {
    letters += [...moved].reduce((sum, [was, to]) => sum + was.length + to.length, 0);
    if (letters > most) {
      return { since: n, moved: said.reverse() };
    }
    if (moved.size > 0) {
      said.push({ n, page, moved: Object.fromEntries(moved) });
    }
  }
  return { since, moved: said.reverse() };
}
