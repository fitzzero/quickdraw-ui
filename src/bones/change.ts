// Small changes to a drawing: data from a board, or lines from somebody who writes. The answer
// says what each one did, and has what takes it back.
import { act, attempt, type Change, type Did, Refused, type Step } from "#bones/act";
import { entriesIn } from "#bones/address";
import { actOnLine, linesIn } from "#bones/lines";
import type { WrongLine } from "#bones/text";
import { entriesOf, type Tree } from "#bones/tree";

export interface Answer {
  readonly tree: Tree;
  /** What was done, in order. To take all of it back, do every `back`, the last one first. */
  readonly did: readonly Did[];
  /** How many boxes no change has touched. */
  readonly same: number;
  /** Every address that a rename or a move has changed: from the old one to the new one. */
  readonly moved: ReadonlyMap<string, string>;
  /** What couldn't be done, or was left out of a line. */
  readonly wrong: readonly WrongLine[];
}

/**
 * Does changes one after another. One that can't be done changes nothing, and the others are done
 * all the same. Lines may name a box by a short address, but data has to name it exactly.
 */
export function change(tree: Tree, changes: readonly Change[] | string): Answer {
  const [did, wrong]: [Did[], WrongLine[]] = [[], []];
  const trail = new Trail();
  let now = tree;
  for (const { line, doIt } of asked(changes)) {
    const fail: Fail = (what) => {
      wrong.push({ line, what });
    };
    const step = doIt(now, fail);
    if (step instanceof Refused) {
      fail(step.message);
    } else if (step) {
      const { says, done, back } = step;
      did.push({ says, done, back });
      trail.follow(now, step);
      now = step.tree;
    }
  }
  const count = now.boxes.reduce((sum, top) => sum + entriesOf(top).length, 0);
  return { tree: now, did, same: count - trail.touched.size, moved: trail.moved(), wrong };
}

type Fail = (what: string) => void;
interface Asked {
  readonly line: number;
  readonly doIt: (tree: Tree, fail: Fail) => Step | Refused | undefined;
}
const asked = (changes: readonly Change[] | string): readonly Asked[] =>
  typeof changes === "string"
    ? linesIn(changes).map(({ line, said }) => ({
        line,
        doIt: (tree, fail) => attempt(() => actOnLine(tree, said, fail)),
      }))
    : changes.map((one, k) => ({ line: k + 1, doIt: (tree) => attempt(() => act(tree, one)) }));

/** Knows where the boxes were before the first change. */
class Trail {
  /** The boxes that a change was about, by where they are now. */
  readonly touched = new Set<string>();
  /** Where a box was, by where it is now. A new one was nowhere. */
  private readonly before = new Map<string, string | undefined>();

  follow(tree: Tree, { from, to, tree: next }: Step): void {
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
  }
  moved(): ReadonlyMap<string, string> {
    return new Map(
      [...this.before].flatMap(([now, was]) =>
        was === undefined || was === now ? [] : [[was, now] as const],
      ),
    );
  }
}
