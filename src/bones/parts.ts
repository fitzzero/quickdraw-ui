// What a stroke has found out about parts. It can have hundreds of changes, and all of them ask about the same few.
import { find } from "#bones/address";
import { type Saying, sayingIn } from "#bones/shown-as";
import { type Box, topOf, type Tree } from "#bones/tree";

export class Parts {
  /** For each box that repeats a part, the last one in that chain. */
  private lasts = new Map<Box, Box>();
  private sayings = new Map<Box, Saying>();
  /**
   * The pages that all of this comes from. No page ever changes, it's another one then. So as long as these are in the drawing, all of
   * it is right, also for a box that was gone meanwhile and comes back.
   */
  private pages = new Set<Box>();
  private boxes: Tree["boxes"] = [];

  /** The same as `partOf` in bones/address.ts. */
  partOf(tree: Tree, box: Box): Box {
    this.goOn(tree);
    const way: Box[] = [];
    let one = box;
    while (one.same !== undefined && !this.lasts.has(one)) {
      way.push(one);
      const part = find(tree, one.same);
      this.pages.add(topOf(part).box);
      one = part.box;
    }
    const last = this.lasts.get(one) ?? one;
    way.forEach((each) => this.lasts.set(each, last));
    return last;
  }
  /** The same as `sayingIn` in bones/shown-as.ts. */
  sayingIn(tree: Tree, part: Box): Saying {
    this.goOn(tree);
    const before = this.sayings.get(part);
    if (before) {
      return before;
    }
    const said = sayingIn(tree, part);
    this.sayings.set(part, said);
    // It also comes from every part that a box in there repeats.
    const walk = ({ inside = [] }: Box): void =>
      inside.forEach((kid) => {
        this.partOf(tree, kid);
        walk(kid);
      });
    walk(part);
    return said;
  }
  /** Forgets everything as soon as one of these pages is gone, or is another one now. */
  private goOn({ boxes }: Tree): void {
    if (boxes === this.boxes) {
      return;
    }
    this.boxes = boxes;
    const now = new Set(boxes);
    if ([...this.pages].some((page) => !now.has(page))) {
      this.lasts = new Map();
      this.sayings = new Map();
      this.pages = new Set();
    }
  }
}
