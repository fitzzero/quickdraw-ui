// Following pins across a room's kept strokes, and summarizing strokes whose steps are many.
import type { HistoryEntry } from "#board/beside";
import { onePageGone } from "#board/gone";
import type { Kept } from "#board/room";
import { followStep, type Moved, type Spot } from "#board/stroke";
import type { Beside, Stroke } from "#board/wire";
import { entryAt } from "#bones/address";
import type { Tree } from "#bones/tree";

export type { Tree };

export function keptOf(
  stroke: Stroke,
  before: Tree,
  after: Tree,
  answer: Pick<HistoryEntry, "did" | "moved">,
  besideBack?: Beside,
): Kept {
  const says = stroke.undoes === undefined ? onePageGone(before, after, answer.did) : undefined;
  return {
    stroke,
    did: answer.did,
    ...(says && { says }),
    moved: answer.moved,
    before,
    ...(besideBack && { besideBack }),
  };
}

export function followInRoom(
  tree: Tree,
  priorMoved: readonly { readonly n: number; readonly moved: Moved }[],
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
