// What a scene goes on with when some of the numbers that it gets are none: such a one counts as 0, and one looks from the usual
// place. So one thing without a number takes no other with it.
import type { Spot } from "#engine/shape";
import { HOME } from "#scene/gaze";
import {
  type SceneOptions,
  isTower,
  isWire,
  type Plot,
  type SceneStand,
  type Thing,
} from "#scene/given";
import { amountIn, isNumber, numberOr } from "#sketch/sound";

export function soundOf(given: SceneOptions): SceneOptions {
  const { things, plots, stand, most, named } = given;
  return {
    ...given,
    ...{ most: amountIn(most), things: soundAll(things, soundThing) },
    ...(plots && { plots: soundAll(plots, soundPlot) }),
    ...(stand && { stand: soundStand(stand) }),
    named: isNumber(named) ? named : undefined,
  };
}
/** The very same list when nothing is wrong in it. So nobody has to look for what is different. */
function soundAll<T>(all: readonly T[], soundOne: (one: T) => T): readonly T[] {
  const next = all.map(soundOne);
  return next.every((one, k) => one === all[k]) ? all : next;
}
const isAmount = (one: number): boolean => amountIn(one) === one;
const soundPlot = (plot: Plot): Plot =>
  isAmount(plot.size) ? plot : { ...plot, size: amountIn(plot.size) };
const soundStand = ({ around, above }: SceneStand): SceneStand => ({
  around: numberOr(around, HOME.around),
  above: numberOr(above, HOME.above),
});
const isSpot = (spot: Spot): boolean => spot.length === 3 && spot.every(isNumber);
const soundSpot = ([x, y, z]: Spot): Spot => [numberOr(x, 0), numberOr(y, 0), numberOr(z, 0)];
const soundLine = (line: readonly Spot[]): readonly Spot[] =>
  line.every(isSpot) ? line : line.map(soundSpot);
function soundThing(thing: Thing): Thing {
  if (isTower(thing)) {
    const { floor, high } = thing;
    return isAmount(floor) && isAmount(high)
      ? thing
      : { ...thing, floor: amountIn(floor), high: amountIn(high) };
  }
  if (isWire(thing)) {
    const { thick, glow } = thing;
    const isRight = [thick, glow].every((one) => one === undefined || isNumber(one));
    const through = soundLine(thing.through);
    return isRight && through === thing.through
      ? thing
      : {
          ...{ ...thing, through },
          thick: isNumber(thick) ? thick : undefined,
          glow: isNumber(glow) ? glow : undefined,
        };
  }
  const [upper, lower] = [soundLine(thing.upper), soundLine(thing.lower)];
  return upper === thing.upper && lower === thing.lower ? thing : { ...thing, upper, lower };
}
