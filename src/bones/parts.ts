// What a stroke has found out about parts. It can have hundreds of changes, and all of them ask about the same few.
import { find } from "#bones/address";
import { type Saying, sayingIn } from "#bones/shown-as";
import { type Box, topOf, type Tree } from "#bones/tree";

/** For a box that repeats a part: the last one in that chain, and the box with all facts of the chain. */
type Chain = readonly [last: Box, whole: Box];

export class Parts {
  /** The same as `partOf` in bones/address.ts. */
  readonly partOf: (tree: Tree, box: Box) => Box;
  /** The same as `whole` in bones/address.ts. */
  readonly whole: (tree: Tree, box: Box) => Box;
  /** The same as `sayingIn` in bones/shown-as.ts. */
  readonly sayingIn: (tree: Tree, part: Box) => Saying;

  constructor() {
    /** For each box that repeats a part, the last one in that chain and its whole facts. */
    const chains = new Map<Box, Chain>();
    const sayings = new Map<Box, Saying>();
    /**
     * The pages that all of this comes from. No page ever changes, it's another one then. So as long as these are in the drawing, all of
     * it is right, also for a box that was gone meanwhile and comes back.
     */
    const pages = new Set<Box>();
    let boxes: Tree["boxes"] = [];

    /** Forgets everything as soon as one of these pages is gone, or is another one now. */
    const goOn = ({ boxes: next }: Tree): void => {
      if (next !== boxes) {
        boxes = next;
        const now = new Set(next);
        if ([...pages].some((page) => !now.has(page))) {
          [chains, sayings, pages].forEach((one) => one.clear());
        }
      }
    };
    const follow = (tree: Tree, box: Box): Chain => {
      goOn(tree);
      const way: Box[] = [];
      let one = box;
      while (one.same !== undefined && !chains.has(one)) {
        const part = find(tree, one.same);
        pages.add(topOf(part).box);
        way.push(one);
        one = part.box;
      }
      let [last, all] = chains.get(one) ?? [one, one];
      for (const each of way.reverse()) {
        chains.set(each, [last, (all = { ...all, ...each })]);
      }
      return [last, all];
    };
    this.partOf = (tree, box) => follow(tree, box)[0];
    this.whole = (tree, box) => follow(tree, box)[1];
    this.sayingIn = (tree, part) => {
      goOn(tree);
      const said = sayings.get(part) ?? sayingIn(tree, part, this);
      sayings.set(part, said);
      return said;
    };
  }
}
