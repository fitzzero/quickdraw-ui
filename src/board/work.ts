// A drawing to which somebody does one change after another, where each has to know what those before it have made of it.
import { now } from "#board/follow";
import type { Change } from "#bones/act";
import { entryAt, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { forNobody, withoutState } from "#bones/fields";
import { type Box, type Facts, isSame, type Tree } from "#bones/tree";

export class Work {
  tree: Tree;
  readonly changes: Change[] = [];
  readonly given = new Map<string, string>();
  /** Something couldn't be done, and all that comes after it needs that. */
  isStuck = false;

  constructor(tree: Tree) {
    this.tree = tree;
  }
  /** Does it if it can be done, and says whether it was. */
  try(one: Change): boolean {
    const answer = this.isStuck ? undefined : change(this.tree, [one]);
    if (!answer || answer.wrong.length > 0) {
      return false;
    }
    this.tree = answer.tree;
    this.changes.push(one);
    return true;
  }
  do(one: Change): void {
    this.isStuck = !this.try(one) || this.isStuck;
  }
  set(box: string, facts: Facts, not: readonly (keyof Facts)[] = []): void {
    if (Object.keys(facts).length + not.length > 0) {
      this.do({ do: "set", box, facts, ...(not.length > 0 && { not }) });
    }
  }
  /** From now on, this text is for no field. */
  untie(path: string, wasFor?: boolean): void {
    const box = this.boxAt(path);
    this.state(path, forNobody(box, wasFor).onlyIn, box.for === undefined ? [] : ["for"]);
  }
  /** From now on, a box is there in every state of the one around it. */
  always(path: string): void {
    this.state(path, withoutState(this.boxAt(path)).onlyIn);
  }
  /** A box says only this about its states, and nothing of these facts any more. */
  private state(path: string, onlyIn: Facts["onlyIn"], not: readonly (keyof Facts)[] = []): void {
    const { onlyIn: before } = this.boxAt(path);
    const isElse = onlyIn !== undefined && !isSame(onlyIn, before);
    const isGone = onlyIn === undefined && before !== undefined;
    this.set(path, isElse ? { onlyIn } : {}, isGone ? [...not, "onlyIn"] : not);
  }
  /** Does it if it can be done and all is right after that. Otherwise, nothing has happened. */
  tryIf(one: Change, isRight: () => boolean): boolean {
    const before = this.tree;
    const isDone = this.try(one);
    if (isDone && !isRight()) {
      this.tree = before;
      this.changes.pop();
      return false;
    }
    return isDone;
  }
  /** Says this as well, unless something else that the box says itself would have to go for that. */
  add(path: string, facts: Facts): boolean {
    const box = this.boxAt(path);
    return this.tryIf({ do: "set", box: path, facts }, () =>
      isSame(this.boxAt(path), { ...box, ...facts }),
    );
  }
  boxAt(path: string): Box {
    return entryAt(this.tree, path)?.box ?? { name: nameIn(path) };
  }
  /** Where a box is by now. One that went into another part can have gone on together with that one. */
  nowAt(path: string): string {
    const to = now(path, this.given);
    return to === path ? path : this.nowAt(to);
  }
}
