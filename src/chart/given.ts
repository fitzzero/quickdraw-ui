// What an app hands over for a chart, and what it means where it says nothing. All of it is numbers and words: no geometry, and
// no color.
import type { ChartWhole } from "#chart/whole";
import type { Id } from "#engine/list";
import { exactAt, lastOf, type Series, type Window } from "#chart/series";
import { amountIn, isNumber, numberOr } from "#sketch/sound";

/** One thing whose numbers change over time, such as a machine, a kind of machines, or a day. */
export interface Lane {
  readonly id: Id;
  readonly name: string;
  /** Which kind of thing it is. The look has a color for each, and shades of that for several of one kind. */
  readonly kind?: string;
  /** One value for each step of time. Where nobody has measured, it's `null`. */
  readonly of: Series;
}
/** Where somebody is in a chart. It's plain data, so an app can keep it in its address. Whatever it leaves out is as usual. */
export interface ChartView {
  /** The moment at which the plane of light stands, in the same seconds as `from`. */
  readonly at?: number | undefined;
  /** The lane that somebody has chosen. */
  readonly chosen?: Id | undefined;
  /** Flat and from the front, or in its depth. On a phone and for whoever wants less motion, a chart begins at its front. */
  readonly isFront?: boolean | undefined;
  /** Which part of the time one sees: from when to when, in seconds. It stays there, also when new values come in. */
  readonly window?: readonly [from: number, to: number] | undefined;
  /** One sees the last so many seconds instead, and goes along with every new value. With a `window`, this says nothing. */
  readonly last?: number | undefined;
}
/** Only what can be a view. Somebody can have kept it with an address long ago, and an address can say anything. */
export function soundView(view: unknown): ChartView {
  const { at, chosen, isFront, window, last } = (view ?? {}) as Readonly<Record<string, unknown>>;
  const [from, to] = Array.isArray(window) ? (window as readonly unknown[]) : [];
  return {
    ...(isNumber(at) && { at }),
    ...((typeof chosen === "string" || isNumber(chosen)) && { chosen }),
    ...(typeof isFront === "boolean" && { isFront }),
    ...(isNumber(from) && isNumber(to) && from < to && { window: [from, to] }),
    ...(isNumber(last) && last > 0 && { last }),
  };
}
export interface ChartOptions {
  /** What one sees there in a few words, for whoever can't see it. */
  readonly says: string;
  /** The most that there can be, such as all that a battery holds. The scale ends there, and never changes by itself. */
  readonly most: number;
  /** What is counted, such as "kW". It stands behind each number. */
  readonly unit?: string;
  /** When the first value was measured, in seconds, and how many lie between two values. */
  readonly from: number;
  readonly step: number;
  readonly lanes: readonly Lane[];
  /**
   * What lies behind each other. With `"each"`, that's what adds up to a whole, and the whole stands on the wall behind it. With
   * all others, a lane is the same time once more, a day, a week or a month earlier.
   */
  readonly depth?: "each" | "days" | "weeks" | "months";
  /** The same hours of other days. On the wall, a pale band goes from the lowest to the highest of them. */
  readonly usual?: readonly Series[];
  /**
   * Which lanes led here, from the first chart to this one. When it gets longer by a lane of this chart, the chart goes into
   * that lane. When it gets shorter, it comes out again.
   */
  readonly path?: readonly Id[];
  /** Somebody has pressed the lane that is chosen already, and wants to see what is in it. */
  readonly onOpen?: (id: Id) => void;
  /** Somebody wants to go back out of it. */
  readonly onBack?: () => void;
  readonly view?: ChartView;
  /** Somebody looks at something else. Without it, the chart remembers that by itself. */
  readonly onView?: (view: ChartView) => void;
  /** How a moment is written. Without it, the seconds count from midnight, and it's a time of day. */
  readonly timeOf?: (time: number) => string;
  /** How a value is written, with its unit. */
  readonly amountOf?: (value: number) => string;
  /** How a line of the scale is written. Without it, that's the same as for a value. */
  readonly levelOf?: (value: number) => string;
  /** A small one for a tile: one line at its front, without any words around it. */
  readonly isSmall?: boolean;
  /** What the boxes of the drawing are called in which its words stand. */
  readonly words?: { readonly lane?: string; readonly mark?: string };
  /** When it lies behind a page: the box whose room it takes there. */
  readonly within?: string | undefined;
}

/** With one number that is none, a chart still shows all others. Values that aren't numbers are gaps in their lane anyway. */
export function soundOf(given: ChartOptions): ChartOptions {
  const { most, from, step, view } = given;
  return {
    ...given,
    ...(view && { view: soundView(view) }),
    ...{ most: amountIn(most), from: numberOr(from, 0) },
    step: isNumber(step) && step > 0 ? step : 1,
  };
}

const [MINUTE, HOUR, DAY] = [60, 3600, 86_400];
/** The steps that a clock and a calendar have. */
const STEPS = [
  ...[1, 2, 5, 10, 15, 30, MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE],
  ...[HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR],
  ...[DAY, 2 * DAY, 5 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 90 * DAY, 180 * DAY, 365 * DAY],
];
/**
 * At which moments a chart says what time it is. There are at most so many spaces between them, and all are on a round one. No two
 * of them are nearer than `least`, because nothing was measured in between.
 */
export function ticksIn([from, to]: Window, most: number, least = 0): readonly number[] {
  const step = STEPS.find((one) => one >= least && (to - from) / one <= most) ?? (to - from) / most;
  const first = Math.ceil(from / step - 1e-6);
  const count = Math.floor(to / step + 1e-6) - first + 1;
  return Array.from({ length: Math.max(0, count) }, (_, k) => (first + k) * step);
}
const two = (number: number): string => String(Math.floor(number)).padStart(2, "0");
/** As a clock writes it, with seconds only where somebody looks that closely. */
export function clockOf(time: number, isFine = false): string {
  const now = ((time % DAY) + DAY) % DAY;
  const clock = `${two(now / HOUR)}:${two((now % HOUR) / MINUTE)}`;
  return isFine ? `${clock}:${two(now % MINUTE)}` : clock;
}
/** As many digits as one can see: a tenth where there are up to a hundred, and none beyond that. */
export const digitsFor = (most: number): number => (most >= 100 ? 0 : most >= 10 ? 1 : 2);

/** All that somebody can leave out, with nothing left open. */
export interface Words {
  readonly timeOf: (time: number) => string;
  /** The same below a chart: a day only has its name there, and a time of day only that. */
  readonly tickOf: (time: number) => string;
  readonly amountOf: (value: number) => string;
  readonly levelOf: (value: number) => string;
}
export function wordsOf(given: ChartOptions): Words {
  const { depth = "each", unit = "", most, step, timeOf } = given;
  const clock = (time: number): string => clockOf(time, step < MINUTE);
  const dayAt = (time: number): number => Math.floor(time / DAY) + 1;
  const isDay = (time: number): boolean => step >= DAY || time % DAY === 0;
  const isLong = depth === "weeks" || depth === "months";
  // Several values of one day are several moments. So the time belongs to the day.
  const usual = (time: number): string =>
    isLong ? `Day ${dayAt(time)}${step < DAY ? `, ${clock(time)}` : ""}` : clock(time);
  const tick = (time: number): string =>
    isLong && isDay(time)
      ? depth === "weeks"
        ? `Day ${dayAt(time)}`
        : `${dayAt(time)}.`
      : clock(time);
  const amount = (value: number): string =>
    `${value.toFixed(digitsFor(most))}${unit === "" ? "" : ` ${unit}`}`;
  const { amountOf = amount, levelOf = amountOf } = given;
  return { timeOf: timeOf ?? usual, tickOf: timeOf ?? tick, amountOf, levelOf };
}
/** The lines of the scale: a quarter of the most, half of it, three quarters, and all of it. */
export const LEVELS = [0.25, 0.5, 0.75, 1] as const;
/** So many spaces lie at most between the times below a chart. */
export const TICKS = 8;

/** All of the time that there is. */
export function rangeOf({
  from,
  step,
  lanes,
}: Pick<ChartOptions, "from" | "step" | "lanes">): Window {
  return [from, from + step * lastOf(lanes.map(({ of }) => of))];
}
/**
 * What one sees of the time. Where old values are gone, it's as much of what is there: nobody has to look at less and less of it,
 * or at everything at once.
 */
export function windowOf(given: ChartOptions, { window, last }: ChartView): Window {
  const [first, end] = rangeOf(given);
  const [from, to] = window ?? (last === undefined ? [first, end] : [end - last, end]);
  const long = Math.min(end - first, to - from);
  const start = Math.max(first, Math.min(end - long, from));
  return long > 0 ? [start, start + long] : [first, end];
}
/** A word at the side of a chart, by what it says there. */
export interface Mark {
  readonly id: string;
  readonly says: string;
}
/** A mark with its place: a moment, or a part of the most. */
export interface Tick extends Mark {
  readonly at: number;
  /** Counted from the beginning of all time. Where there's no room for all of them, the even ones stay. */
  readonly nth: number;
}
export function timesOf(given: ChartOptions, view: ChartView): readonly Tick[] {
  const { tickOf } = wordsOf(given);
  const all = ticksIn(windowOf(given, view), TICKS, given.step);
  const step = (all[1] ?? 1) - (all[0] ?? 0) || 1;
  return all.map((at) => ({ id: `t${at}`, says: tickOf(at), at, nth: Math.round(at / step) }));
}
export function levelsOf(given: ChartOptions): readonly Tick[] {
  const { levelOf } = wordsOf(given);
  return LEVELS.map((at, nth) => ({ id: `l${at}`, says: levelOf(at * given.most), at, nth }));
}
/** What stands at the plane: the moment above it, and the value of the chosen lane beside its line. */
export const [MOMENT, VALUE] = ["moment", "value"] as const;
/** What a lane has at a moment. */
export interface Read {
  readonly id: Id;
  readonly name: string;
  /** What was measured then. It's never smoothed. */
  readonly value: number | null;
  readonly says: string;
}
export interface Reads {
  /** The moment that somebody reads. As long as nobody has chosen one, that's the last one. */
  readonly at: number;
  readonly says: string;
  readonly lanes: readonly Read[];
  /** What all of them add up to. When one of them has a gap, nobody knows that. */
  readonly sum: number | null;
  /** The same for a ring or a meter beside the chart, with the colors that their lanes have. */
  readonly whole: ChartWhole;
}
/** What stands there when nobody has measured. */
export const NOTHING = "–";
/** Which value somebody reads, counted from the first one. When that is gone by now, it's as if nobody had chosen any. */
export function nthOf({ from, step, lanes }: ChartOptions, { at }: ChartView): number | undefined {
  const nth = at === undefined ? -1 : Math.round((at - from) / step);
  return nth < 0 ? undefined : Math.min(nth, lastOf(lanes.map(({ of }) => of)));
}
export function readsOf(given: ChartOptions, view: ChartView): Reads {
  const { from, step, lanes, most, depth = "each" } = given;
  const { timeOf, amountOf } = wordsOf(given);
  const nth = nthOf(given, view) ?? lastOf(lanes.map(({ of }) => of));
  const all = lanes.map(({ id, name, of }): Read => {
    const value = exactAt(of, nth);
    return { id, name, value, says: value === null ? NOTHING : amountOf(value) };
  });
  const isKnown = depth === "each" && all.every(({ value }) => value !== null);
  const parts = lanes.map(({ id, kind }, k) => ({
    ...{ id, value: all[k]?.value ?? null },
    ...(kind !== undefined && { kind }),
  }));
  return {
    ...{ at: from + nth * step, says: timeOf(from + nth * step), lanes: all },
    sum: isKnown ? all.reduce((sum, { value }) => sum + (value ?? 0), 0) : null,
    whole: { most, parts, depth, chosen: view.chosen },
  };
}
