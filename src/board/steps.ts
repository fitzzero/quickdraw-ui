// What a page knows of each change that it has done itself: where its box was before, and where it is now.
import type { Moved } from "#board/follow";
import type { Change, Did } from "#bones/act";
import { around, isIn, join, nameIn } from "#bones/address";

export interface PriorStep {
  readonly added?: string;
  readonly inv?: Moved;
}

export interface AppliedStep {
  readonly added?: string;
  readonly moved?: Moved;
  /** True when `added` is already in `sure` coordinates and only needs post-`sure` steps. */
  readonly fromSure?: true;
}

export interface TrackedChange {
  readonly change: Change;
  readonly prior?: PriorStep | undefined;
}

export function priorOfDone(done: Change): PriorStep | undefined {
  if (done.do === "add") {
    return { added: join(done.into ?? "", done.box.name) };
  }
  if (done.do === "rename") {
    const to = join(around(done.box), done.name);
    return to === done.box ? undefined : { inv: new Map([[to, done.box]]) };
  }
  if (done.do === "move") {
    const into = done.into ?? around(done.box);
    if (isIn(into, done.box)) {
      return undefined;
    }
    const to = join(into, nameIn(done.box));
    return to === done.box ? undefined : { inv: new Map([[to, done.box]]) };
  }
  return undefined;
}

export const trackedOfDid = (did: readonly Did[]): TrackedChange[] =>
  did.map(({ done }) => ({ change: done, prior: priorOfDone(done) }));
