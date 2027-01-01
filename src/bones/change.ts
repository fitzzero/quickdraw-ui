// Small changes to a drawing, as data. The answer says what each one did, and has what takes it back. Lines from
// somebody who writes are in `lines.ts`: a board never gets any, so it doesn't bring along what reads them.
import { act, attempt, type Change, type Did, Refused, type Step } from "#bones/act";
import { Parts } from "#bones/parts";
import type { WrongLine } from "#bones/text";
import { remembered } from "#bones/remembered";
import { Trail } from "#bones/trail";
import type { Box, Tree } from "#bones/tree";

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
    changes.map((one, k) => [k + 1, (now, parts) => attempt(() => act(now, one, parts))]),
  );
/** One of several things to do, and the line in which somebody has asked for it. */
type Turn = readonly [
  line: number,
  doIt: (tree: Tree, parts: Parts) => Step | readonly Step[] | Refused | undefined,
];
/** The same for whatever comes down to such changes. Each of them can also write into `wrong` by itself. */
export function inTurn(tree: Tree, turns: readonly Turn[], wrong: WrongLine[] = []): ChangedTree {
  const run = new Run(tree, wrong);
  turns.forEach((turn) => run.go(turn));
  return run.answer();
}
/** A box and all that is in it. Nobody needs a list of them to know how many there are. */
const countIn = ({ inside = [] }: Box): number =>
  inside.reduce((sum, box) => sum + countIn(box), 1);
const countOn = remembered((page) => ({ boxes: countIn(page) }));
/** What was done, and which addresses are others by that. */
interface Done extends Pick<Did, "done"> {
  readonly moved: () => ChangedTree["moved"];
}
function movedBy(tree: Tree, step: Step): ChangedTree["moved"] {
  const trail = new Trail();
  trail.follow(tree, step);
  return trail.moved();
}
/** Does one thing after another. So whoever has to know in between what came of the last one needn't do it twice. */
export class Run {
  tree: Tree;
  private readonly did: Did[] = [];
  private readonly trail = new Trail();
  private readonly parts = new Parts();
  private readonly wrong: WrongLine[];
  constructor(tree: Tree, wrong: WrongLine[] = []) {
    [this.tree, this.wrong] = [tree, wrong];
  }
  /** Does the next one, and gives back what it did step by step: nothing when it can't be done. */
  go([line, doIt]: Turn): readonly Done[] {
    const step = doIt(this.tree, this.parts);
    if (step instanceof Refused) {
      this.wrong.push({ line, what: step.message });
      return [];
    }
    const steps = step && "tree" in step ? [step] : (step ?? []);
    return steps.map((one) => {
      const { tree, did, trail } = this;
      const { says, done, back } = one;
      did.push({ says, done, back });
      trail.follow(tree, one);
      this.tree = one.tree;
      return { done, moved: () => movedBy(tree, one) };
    });
  }
  answer(): ChangedTree {
    const { tree, did, trail, wrong } = this;
    const count = tree.boxes.reduce((sum, page) => sum + countOn(page).boxes, 0);
    wrong.sort((a, b) => a.line - b.line);
    return { tree, did, same: count - trail.touched.size, moved: trail.moved(), wrong };
  }
}
