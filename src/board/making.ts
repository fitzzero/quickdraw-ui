// What a stroke of one's own makes of the board that one sees, before anybody else has heard of it.
import { besideAfter, besideThen, type Maps, snapshotBeside, withUnplaced } from "#board/beside";
import { fit } from "#board/fit";
import { refusedAnswer, wrongGrowth } from "#board/limits";
import { followBeside, type Moved } from "#board/stroke";
import type { Pending } from "#board/sync";
import type { Beside } from "#board/wire";
import type { Change } from "#bones/act";
import { type ChangedTree, change } from "#bones/change";
import type { Tree } from "#bones/tree";

export type MakeOptions = Pick<Pending, "undoes" | "kind" | "whole" | "seen"> & {
  readonly isExact?: boolean;
};
/** What one sees of a board right now. */
interface Seen extends Maps {
  readonly shown: Tree;
}
interface Making {
  readonly answer: ChangedTree;
  /** What comes of it beside the drawing. Without this, nothing is done at all, and the answer says why. */
  readonly made?: {
    readonly beside: Beside | undefined;
    readonly besideBack: Beside | undefined;
    /** Where a box has landed whose name was taken. */
    readonly gave: Moved;
    /** Whether something is another one now, in the drawing or beside it. */
    readonly isOther: boolean;
  };
}

export function makingOf(
  here: Seen,
  changes: readonly Change[],
  beside: Beside | undefined,
  { undoes, isExact, whole, seen }: MakeOptions,
): Making {
  const { shown: before, places, notes } = here;
  const gave = new Map<string, string>();
  const fitted = isExact ? { changes, wrong: [] } : fit(before, changes, gave);
  const done = change(before, fitted.changes);
  const answer = { ...done, wrong: [...fitted.wrong, ...done.wrong] };
  const filled = isExact ? beside : withUnplaced(before, places, beside, seen);
  const own = filled && besideAfter(followBeside(filled, gave), changes, answer.tree);
  const next = besideThen(here, answer.moved, own);
  // Only the server knows how large the board was before the stroke that somebody takes back.
  const tooBig =
    undoes === undefined
      ? wrongGrowth([before, here], [answer.tree, next], answer.moved)
      : undefined;
  if (tooBig !== undefined || (whole && answer.wrong.length > 0)) {
    const more = tooBig === undefined ? [] : [{ line: 1, what: tooBig }];
    return { answer: refusedAnswer(before, [...answer.wrong, ...more]) };
  }
  const besideBack = snapshotBeside(own, places, notes, before, seen);
  const isOther = answer.tree !== before || next.isOther;
  return { answer, made: { beside: own, besideBack, gave, isOther } };
}
