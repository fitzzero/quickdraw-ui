// Where each box was before some changes, and where it is after them.
import type { Step } from "#bones/act";
import { around, entriesIn, isIn, join } from "#bones/address";
import type { Tree } from "#bones/tree";

/** Knows where the boxes were before the first change. */
export class Trail {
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
