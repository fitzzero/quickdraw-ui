// Finds what leads to itself: two boxes that each stand beside the other, or a part of itself.

/**
 * The circle that everything is in, named by one that is in it too. Most are alone in theirs.
 * It never calls itself, because a chain of boxes can be as long as a text.
 */
export function circlesOf<T>(
  starts: readonly T[],
  next: (one: T) => readonly T[],
): ReadonlyMap<T, T> {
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
  // Then back, from the last one done. Whatever still leads there is in one circle with it.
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
  return circles;
}
