// One value of a most, as a thin bar with round ends. When it's made of several things, each of them has its color.
import { flowing } from "#chart/flow";
import { type ChartWhole, wholeOf } from "#chart/whole";
import type { Sketch } from "#engine/sketch";
import { faded } from "#skin/mix";

/** Between two parts one sees a bit of what is below. */
const [GAP, LEAST] = [2, 2];
export function meter(whole: ChartWhole): Sketch {
  const { ids, shares, inks, key } = wholeOf(whole);
  return flowing(whole.says ?? "", {
    ...{ ids, numbers: shares, key: `meter ${key}` },
    draw: (pen, { wide, high, paper }, numbers) => {
      const round = high / 2;
      pen.box({ x: 0, y: 0, wide, high }, { fill: faded(paper.ink, 0.12), round });
      let at = 0;
      for (const [k, { ink }] of inks(paper).entries()) {
        const long = (numbers[k] ?? 0) * wide;
        if (long > 0.05) {
          const seen = Math.max(LEAST, Math.min(wide - at, long) - (numbers.length > 1 ? GAP : 0));
          pen.box(
            { x: at, y: 0, wide: Math.max(numbers.length > 1 ? LEAST : high, seen), high },
            { fill: ink, round },
          );
        }
        at += long;
      }
    },
  });
}
/** The color of a thing, as a small sign before its name. */
export function sign(whole: ChartWhole): Sketch {
  const { ids, inks, key } = wholeOf(whole);
  return flowing("", {
    ...{ ids, numbers: [], key: `sign ${key}` },
    draw: (pen, { wide, high, paper }) => {
      const [own] = inks(paper);
      const round = Math.min(wide, high) / 2;
      pen.box({ x: 0, y: 0, wide, high }, { fill: own?.ink ?? paper.ink, round });
    },
  });
}
