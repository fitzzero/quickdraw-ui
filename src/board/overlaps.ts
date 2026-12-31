// Which of many rectangles lie over each other. Whoever compares each one with all others takes a hundred times as long for ten
// times as many of them. So they come one after another from one side to the other, and each is only compared with those that
// haven't ended yet.
import { common, end, type Rect, start } from "#board/rect";

/** Two of them, with the lower number first, and how much they have in common, in whole pixels. */
export type Overlap = readonly [one: number, two: number, area: number];
const [BOTH, FIRST] = [[0, 1], [0]] as const;

/**
 * All pairs with at least one of the first `count` in them. After more than `most` pairs, it finds no others: with thousands at
 * the same place, there would be millions.
 */
export function overlapsIn(all: readonly Rect[], count: number, most: number): readonly Overlap[] {
  const way = wayFor(all);
  const order = [...all.keys()].sort(
    (one, two) => start(all[one] as Rect, way) - start(all[two] as Rect, way),
  );
  const found: Overlap[] = [];
  /** Those that haven't ended yet: of the first ones, and of all others. */
  const open: [readonly number[], readonly number[]] = [[], []];
  for (const nth of order) {
    const [own, isFirst] = [all[nth] as Rect, nth < count];
    for (const which of isFirst ? BOTH : FIRST) {
      const list = open[which].filter((other) => end(all[other] as Rect, way) > start(own, way));
      open[which] = list;
      for (const other of list) {
        const area = Math.round(common(own, all[other] as Rect));
        if (area > 0) {
          found.push([Math.min(nth, other), Math.max(nth, other), area]);
        }
      }
    }
    if (found.length > most) {
      break;
    }
    const which = isFirst ? 0 : 1;
    open[which] = [...open[which], nth];
  }
  return found;
}
/** In a long row, that's from left to right. The other way, all of them would be there at the same time. */
function wayFor(all: readonly Rect[]): 0 | 1 {
  const [across, down] = BOTH.map((way) => {
    let [first, last, sum] = [Infinity, -Infinity, 0];
    for (const one of all) {
      const [from, to] = [start(one, way), end(one, way)];
      [first, last, sum] = [Math.min(first, from), Math.max(last, to), sum + to - from];
    }
    return sum / (last - first);
  }) as [number, number];
  return across < down ? 0 : 1;
}
