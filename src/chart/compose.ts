// Puts a chart together for one picture: which one somebody sees right now, how it stands, from where they look at it, and where
// the plane is. Whoever draws it and whoever wants to know what is below the mouse both start from here.
import type { Scene } from "#chart/draw";
import {
  type ChartOptions,
  levelsOf,
  rangeOf,
  timesOf,
  type ChartView,
  windowOf,
} from "#chart/given";
import { inksIn } from "#chart/inks";
import { lineAt, type Series, type Window } from "#chart/lines";
import { eased, type Into, type Pose, poseAt, poseInto } from "#chart/pose";
import { layOf, type Side, type Sides } from "#chart/side";
import { type Around, eyeOf, highOf, type Size, type Stage, stageFor } from "#chart/stage";
import type { Point } from "#engine/shape";
import {
  cameraOf,
  crossAt,
  type Eye,
  eyeBetween,
  eyeFrom,
  type Passing,
  type Stance,
  stanceOf,
} from "#scene/eye";
import type { Paper } from "#skin/skin";

/** All that says what one sees right now. */
export interface Now {
  readonly given: ChartOptions;
  readonly view: ChartView;
  /** In seconds. It can still be on its way to the one of the view. */
  readonly window: Window;
  readonly size: Size;
  readonly edges: Around;
  readonly paper: Paper;
  /** How far it has turned to its front. */
  readonly front: number;
  readonly lean: Point;
  /** The mouse, or a finger. */
  readonly hand: Point | undefined;
  /** Somebody goes into a lane, or comes out of it. `at` goes from 0 to 1. */
  readonly into:
    | {
        readonly outer: ChartOptions;
        readonly inner: ChartOptions;
        readonly lane: number;
        readonly at: number;
      }
    | undefined;
  /** One chart gets pale, and the next one comes. */
  readonly fade: { readonly from: ChartOptions; readonly at: number } | undefined;
  /** All of it comes with a page, or goes. */
  readonly passing?: Passing | undefined;
}
/** One picture of a chart. Only a pencil is missing. */
export interface Composed {
  readonly scene: Omit<Scene, "pen" | "lifts">;
  readonly eye: Eye;
  readonly camera: ReturnType<typeof cameraOf>;
  /** The moment at which the plane stands, in seconds. */
  readonly at: number | undefined;
  /** One sees the chart that code has given last, and not one that is about to go. */
  readonly isOwn: boolean;
}

/** From one point of a line to the next one there are at least so many pixels, and a line has at most so many. */
const [PIXELS, POINTS] = [1.6, 420];
const pointsFor = ({ wide }: Stage): number => Math.max(24, Math.min(POINTS, wide / PIXELS));
/** Which chart one sees, and how it stands. */
interface Shown {
  readonly given: ChartOptions;
  readonly pose: Pose;
  readonly much: number;
  readonly chosen: number | undefined;
}
const isSum = ({ depth = "each" }: ChartOptions): boolean => depth === "each";
function shownOf({ given, view, front, into, fade }: Now): Shown {
  if (into) {
    const { isOuter, pose } = poseInto(into.at, front, isSum(into.inner));
    const outer = isSum(into.outer) ? pose : { ...pose, stacked: 0 };
    return isOuter
      ? { given: into.outer, pose: outer, much: 1, chosen: into.lane }
      : { given: into.inner, pose, much: 1, chosen: undefined };
  }
  const isGoing = fade !== undefined && fade.at < 0.5;
  const own = isGoing ? fade.from : given;
  const lane = given.lanes.findIndex(({ id }) => id === view.chosen);
  const isChosen = !isGoing && lane >= 0;
  const pose = { ...poseAt(front, isSum(own)), others: isChosen ? PALE : 1 };
  const much = fade ? Math.abs(1 - 2 * eased(fade.at)) : 1;
  return { given: own, pose, much, chosen: isChosen ? lane : undefined };
}
/** What somebody has chosen is bright, and one still sees so much of all others. */
const PALE = 0.3;

const stageOf = ({ size, edges }: Pick<Now, "size" | "edges">, given: ChartOptions): Stage =>
  stageFor(size, edges, { count: given.lanes.length, isSum: isSum(given) });
/** From where one sees it. */
function eyeIn(now: Now, stage: Stage): Eye {
  const { front, lean, into, passing } = now;
  const eye = into
    ? eyeBetween(
        eyeOf(stageOf(now, into.outer), front, lean),
        eyeOf(stageOf(now, into.inner), front, lean),
        eased(into.at),
      )
    : eyeOf(stage, front, lean);
  return passing ? eyeFrom(eye, passing) : eye;
}
/** From where one sees a chart that rests, for whatever goes when it comes. */
export const stanceFor = (now: Pick<Now, "given" | "size" | "edges" | "front">): Stance =>
  stanceOf(eyeOf(stageOf(now, now.given), now.front));
export function compose(now: Now, sides: Sides): Composed {
  const { paper, front, into, view, passing } = now;
  const shown = shownOf(now);
  const { given, pose, chosen } = shown;
  const seen = passing?.much ?? 1;
  const stage = stageOf(now, given);
  const eye = eyeIn(now, stage);
  const window = given === now.given ? now.window : windowOf(given, { window: now.window });
  const side = sides.sideFor(given, paper, window, pointsFor(stage));
  const high = highOf(stage, front) * seen;
  const was = into && given === into.inner ? laneIn(now, side, sides, stage) : undefined;
  const laid = layOf(side, pose, high, was && { row: was.row, much: was.like });
  const at = momentOf(now, given, { eye, stage, window });
  const across = acrossIn(window, stage);
  const scene: Composed["scene"] = {
    ...{ stage, pose, side, laid, high, much: shown.much * seen, chosen, ...inksIn(paper) },
    times: timesOf(given, view).map((tick) => across(tick.at)),
    levels: levelsOf(given).map((tick) => tick.at),
    plane: at === undefined ? undefined : across(at),
    hasEnds: window[1] >= rangeOf(given)[1] - given.step / 100,
    ...(was && {
      lane: { ...heightsOf(was.row, given.most, high), ink: was.ink, much: was.lane },
    }),
  };
  return { scene, eye, camera: cameraOf(eye), at, isOwn: given === now.given };
}
/** Where a moment stands, from the middle of the chart. */
const acrossIn =
  ([from, to]: Window, { wide }: Stage) =>
  (at: number): number =>
    ((at - from) / (to - from || 1) - 0.5) * wide;
const heightsOf = (
  row: Series,
  most: number,
  high: number,
): { foot: number[]; top: (number | undefined)[] } => ({
  foot: row.map(() => 0),
  top: row.map((value) =>
    value === null ? undefined : (Math.min(1.1 * most, value) / most) * high,
  ),
});
/** What the parts were before: the line of their lane, at the same moments, and how much one still sees of it. */
function laneIn(
  { into, front, paper, window }: Now,
  { given, lines }: Side,
  sides: Sides,
  stage: Stage,
): (Pick<Into, "lane" | "like"> & { readonly row: Series; readonly ink: number }) | undefined {
  if (!into) {
    return undefined;
  }
  const { outer, lane, at } = into;
  const { of } = outer.lanes[lane] ?? {};
  const side = sides.sideFor(outer, paper, windowOf(outer, { window }), pointsFor(stage));
  const [last, flow] = [rangeOf(outer)[1], side.lines.flows[lane]];
  const row = lines.moments.map((moment) => {
    const time = given.from + moment * given.step;
    const isThere = of && flow && time >= outer.from && time <= last + 1e-6;
    return isThere ? lineAt(of, (time - outer.from) / outer.step, flow) : null;
  });
  const { lane: much, like } = poseInto(at, front, true);
  return { row, ink: side.inks[lane] ?? paper.ink, lane: much, like };
}

/** Where the bright edge of the plane is. */
const nearOf = ({ edge }: Stage, front: number): number => -edge * (1 - front);
/**
 * Where a point of the page is across what one sees of the time: 0 is where that begins, and 1 where it ends. It's worked out from
 * where one looks in this very picture. Above the horizon, nobody knows.
 */
export function partAt(hand: Point, eye: Eye, stage: Stage, front: number): number | undefined {
  const spot = crossAt(eye, hand, [2, nearOf(stage, front)]);
  return spot && spot[0] / stage.wide + 0.5;
}
/** The plane goes right through the mouse. */
function momentOf(
  { hand, front, view }: Now,
  given: ChartOptions,
  {
    eye,
    stage,
    window: [from, to],
  }: { readonly eye: Eye; readonly stage: Stage; readonly window: Window },
): number | undefined {
  const part = hand && partAt(hand, eye, stage, front);
  if (part !== undefined) {
    return from + Math.min(1, Math.max(0, part)) * (to - from);
  }
  const { at } = view;
  const [first, last] = rangeOf(given);
  return at !== undefined && at >= Math.max(first, from) && at <= Math.min(last, to)
    ? at
    : undefined;
}
