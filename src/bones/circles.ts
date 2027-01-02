// Finds what leads to itself: two boxes that each stand beside the other, or a part of itself.
import { entryAt, join } from "#bones/address";
import type { Entry, Tree } from "#bones/tree";

/** Whether two of them are in one circle: each of them leads to the other one. */
export type InCircle<T> = (one: T, other: T) => boolean;
/**
 * Says that of everything these lead to. Most are alone in their circle.
 * It never calls itself, because a chain of boxes can be as long as a text.
 */
export function circlesOf<T>(starts: readonly T[], next: (one: T) => readonly T[]): InCircle<T> {
  // First forward. What something leads to is done before it is done itself.
  const done: T[] = [];
  const before = new Map<T, T[]>();
  const open: (readonly [one: T, isDone?: true])[] = starts.map((one) => [one]);
  for (let now = open.pop(); now; now = open.pop()) {
    const [one, isDone] = now;
    if (isDone) {
      done.push(one);
    } else if (!before.has(one)) {
      before.set(one, []);
      open.push([one, true]);
      for (const other of next(one)) {
        open.push([other]);
      }
    }
  }
  for (const one of done) {
    for (const other of next(one)) {
      before.get(other)?.push(one);
    }
  }
  // Then back, from the last one done. Whatever still leads there is in one circle with it, and that gets its name.
  const circles = new Map<T, T>();
  for (const start of done.reverse()) {
    const back = [start];
    for (let one = back.pop(); one !== undefined; one = back.pop()) {
      if (!circles.has(one)) {
        circles.set(one, start);
        for (const other of before.get(one) ?? []) {
          back.push(other);
        }
      }
    }
  }
  return (one, other) => circles.get(one) === circles.get(other);
}

/** Says of some boxes whether one of them stands in the very part that it repeats. `partOf` has that part, or nothing when there is none. */
export type Itself = (
  some: readonly Entry[],
  partOf: (one: Entry) => readonly Entry[],
) => InCircle<Entry>;
/** For a whole drawing. A part has everything in it that stands in it, and everything that those repeat. */
export const throughParts =
  (tree: Tree): Itself =>
  (some, partOf) =>
    circlesOf(some, (entry) => {
      const kids = entry.box.inside ?? [];
      return [
        ...kids.flatMap(({ name }) => entryAt(tree, join(entry.path, name)) ?? []),
        ...partOf(entry),
      ];
    });
