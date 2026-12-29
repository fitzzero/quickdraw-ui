// Small changes to a drawing, as data. The answer says what each one did, and has what takes it back. Lines from
// somebody who writes are in `lines.ts`: a board never gets any, so it doesn't bring along what reads them.
import { act, attempt, type Change, type Did, Refused, type Step } from "#bones/act";
import { around, entriesIn, isIn, join } from "#bones/address";
import type { WrongLine } from "#bones/text";
import { entriesOf, type Tree } from "#bones/tree";

export interface ChangedTree {
  readonly tree: Tree;
  /** What was done, in order. To take all of it back, do every `back`, the last one first. */
  readonly did: readonly Did[];
  /** How many boxes no change has touched. */
  readonly same: number;
  /**
   * Every address that a rename or a move has changed: from the old one to the new one. A box that went
   * because it was empty has "Home." for a new one, the box around it and a dot: whatever somebody else
   * wants to put into it goes there. What was in it and is gone as well keeps its old address.
   */
  readonly moved: ReadonlyMap<string, string>;
  /** What couldn't be done, or was left out of a line. */
  readonly wrong: readonly WrongLine[];
}

/**
 * Does changes one after another. One that can't be done changes nothing, and the others are done
 * all the same. Each has to name its box by the whole address.
 */
export const change = (tree: Tree, changes: readonly Change[]): ChangedTree =>
  inTurn(
    tree,
    changes.map((one, k) => [k + 1, (now) => attempt(() => act(now, one))]),
  );
/** One of several things to do, and the line in which somebody has asked for it. */
type Turn = readonly [
  line: number,
  doIt: (tree: Tree) => Step | readonly Step[] | Refused | undefined,
];
/** The same for whatever comes down to such changes. Each of them can also write into `wrong` by itself. */
export function inTurn(tree: Tree, turns: readonly Turn[], wrong: WrongLine[] = []): ChangedTree {
  const did: Did[] = [];
  const trail = new Trail();
  let now = tree;
  for (const [line, doIt] of turns) {
    const step = doIt(now);
    if (step instanceof Refused) {
      wrong.push({ line, what: step.message });
    } else if (step) {
      for (const one of "tree" in step ? [step] : step) {
        const { says, done, back } = one;
        did.push({ says, done, back });
        trail.follow(now, one);
        now = one.tree;
      }
    }
  }
  const count = now.boxes.reduce((sum, top) => sum + entriesOf(top).length, 0);
  wrong.sort((a, b) => a.line - b.line);
  return { tree: now, did, same: count - trail.touched.size, moved: trail.moved(), wrong };
}

/** Knows where the boxes were before the first change. */
class Trail {
  /** The boxes that a change was about, by where they are now. */
  readonly touched = new Set<string>();
  /** Where a box was, by where it is now. A new one was nowhere. */
  private readonly before = new Map<string, string | undefined>();
  /** Where the boxes were that are gone, and among them those that went because they were empty. */
  private readonly gone = new Set<string>();
  private readonly empty = new Set<string>();

  follow(tree: Tree, { from, to, tree: next, done }: Step): void {
    if (next === tree) {
      return;
    }
    const old = from === undefined ? [] : entriesIn(tree, from).map(({ path }) => path);
    const were = old.map((path) => (this.before.has(path) ? this.before.get(path) : path));
    const wereTouched = old.map((path) => this.touched.delete(path));
    for (const path of old) {
      this.before.delete(path);
    }
    // What is inside a box goes along in the same order.
    const now = to === undefined ? [] : entriesIn(next, to).map(({ path }) => path);
    for (const [k, path] of now.entries()) {
      this.before.set(path, were[k]);
      if (k === 0 || from === undefined || wereTouched[k]) {
        this.touched.add(path);
      }
    }
    const [was] = were;
    if (done.do === "remove" && was !== undefined) {
      (done.ifEmpty ? this.empty : this.gone).add(was);
    }
  }
  moved(): ReadonlyMap<string, string> {
    const moved = new Map(
      [...this.before].flatMap(([now, was]) =>
        was === undefined || was === now ? [] : [[was, now] as const],
      ),
    );
    for (const was of this.empty) {
      let home = around(was);
      while (this.empty.has(home)) {
        home = around(home);
      }
      // Around a page, there is no box.
      if (home !== "") {
        moved.set(was, join(moved.get(home) ?? home, ""));
        [...this.gone].filter((one) => isIn(one, was)).forEach((one) => moved.set(one, one));
      }
    }
    return moved;
  }
}
