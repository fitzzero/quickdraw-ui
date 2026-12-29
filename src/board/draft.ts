// Writes changes down one after another, and says where each box is after them.
import type { Change } from "#bones/act";
import { around, join, nameIn } from "#bones/address";
import type { Where } from "#bones/edit";
import type { Box, Facts } from "#bones/tree";

/** What a box says about its place in the one around it. Somewhere else, it isn't true any more. */
const LOCAL = ["rest", "at", "placed", "onlyIn"] as const;

/** What a box says about itself in a new place, and what it has no reason to say any more. */
export interface Says {
  readonly now: Facts;
  readonly not?: readonly (keyof Facts)[];
}

export class Draft {
  readonly changes: Change[] = [];

  /** Returns the address that the box has then, and so do `move` and `rename`. */
  add(into: string, box: Box, place: Where = "last"): string {
    this.changes.push({ do: "add", into, box, place });
    return join(into, box.name);
  }
  move(box: string, into: string, place: Where = "last"): string {
    this.changes.push({ do: "move", box, into, place });
    return join(into, nameIn(box));
  }
  rename(box: string, name: string): string {
    this.changes.push({ do: "rename", box, name });
    return join(around(box), name);
  }
  /** Whatever somebody else puts into the box meanwhile, the box stays with it. */
  removeEmpty(box: string): void {
    this.changes.push({ do: "remove", box, ifEmpty: true });
  }
  /** Writes nothing down when there is nothing to say. */
  set(box: string, facts: Facts, not: readonly (keyof Facts)[] = []): void {
    if (Object.keys(facts).length > 0 || not.length > 0) {
      this.changes.push({ do: "set", box, facts, ...(not.length > 0 && { not }) });
    }
  }
  /** Says what is true about a box in its new place. `was` is what it said before. */
  settle(box: string, was: Box, { now, not = [] }: Says): void {
    const gone = [...LOCAL, ...not].filter(
      (name) => was[name] !== undefined && now[name] === undefined,
    );
    this.set(box, newsIn(was, now), gone);
  }
  /**
   * The same in two steps, for a box that gets other company in between. What isn't true any more goes
   * before that, because it might not go with them. What is new comes after it.
   */
  leave(box: string, was: Box, { now, not = [] }: Says): void {
    const gone = [...LOCAL, ...not].filter(
      (name) => was[name] !== undefined && now[name] !== was[name],
    );
    this.set(box, {}, gone);
  }
  arrive(box: string, was: Box, { now }: Says): void {
    this.set(box, newsIn(was, now));
  }
}
const newsIn = (was: Box, now: Facts): Facts =>
  Object.fromEntries(
    Object.entries(now).filter(([name, value]) => was[name as keyof Facts] !== value),
  ) as Facts;
