// Draws a chart in space: the floor with its times, the wall with the scale, each lane from the back to the front, and the
// plane of light between them. All of it is points in space, and whoever draws brings them onto the page.
import { brightOf, type Inks, SHINE } from "#chart/inks";
import type { SpacePen } from "#chart/pen";
import type { Pose } from "#chart/pose";
import type { Heights, Laid, Side } from "#chart/side";
import { type Stage, topOf } from "#chart/stage";
import type { Spot } from "#engine/shape";
import { faded, mixColor } from "#skin/mix";
import type { Color } from "#skin/skin";

export interface Scene extends Inks {
  readonly pen: SpacePen;
  readonly stage: Stage;
  readonly pose: Pose;
  readonly side: Side;
  readonly laid: Laid;
  /** So high is the most right now. */
  readonly high: number;
  /** How much one sees of all of it. */
  readonly much: number;
  readonly chosen: number | undefined;
  /** Where each time of day stands that has a line, from the middle of the chart. */
  readonly times: readonly number[];
  /** As parts of the most. */
  readonly levels: readonly number[];
  /** Where the plane stands. */
  readonly plane: number | undefined;
  /** What was a lane before, on top of its parts. */
  readonly lane?: Heights & { readonly ink: Color; readonly much: number };
  /** By so much the name of a lane stands above the end of it. */
  readonly lifts: readonly number[];
  /** One sees the newest value at the end of each line. */
  readonly hasEnds: boolean;
}

/** Where each moment stands, from the middle of the chart. */
export const acrossAt = ({ lines: { window } }: Side, { wide }: Pick<Stage, "wide">) => {
  const [from, to] = window;
  const long = to - from || 1;
  return (moment: number): number => ((moment - from) / long - 0.5) * wide;
};
/** How far back the wall is. */
export const wallOf = ({
  stage: { gap },
  pose: { apart },
  side,
}: Pick<Scene, "stage" | "pose" | "side">): number => side.given.lanes.length * gap * apart + 1;
/** How high a line is between two of its points. */
export function heightAt(side: Side, { top }: Heights, moment: number): number | undefined {
  const { moments } = side.lines;
  const next = Math.max(
    1,
    moments.findIndex((one) => one >= moment),
  );
  const [from = 0, to = 0, a, b] = [moments[next - 1], moments[next], top[next - 1], top[next]];
  const part = to > from ? Math.min(1, Math.max(0, (moment - from) / (to - from))) : 0;
  return a === undefined || b === undefined ? (part < 0.5 ? a : b) : a + (b - a) * part;
}

export function drawChart(scene: Scene): void {
  const { side, pose, stage } = scene;
  drawRoom(scene);
  drawWall(scene);
  const [last, gap] = [side.given.lanes.length - 1, stage.gap * pose.apart];
  for (let n = last; n >= 0; n--) {
    // What stands in front of a piece of the plane is drawn later, and covers it.
    drawPlane(scene, n * gap, n === last ? wallOf(scene) : (n + 1) * gap);
    drawLane(scene, n, n * gap);
  }
  if (scene.lane && scene.lane.much > 0) {
    drawLine(scene, scene.lane, {
      ink: scene.lane.ink,
      z: 0,
      much: scene.lane.much,
      isBright: true,
    });
  }
  drawEdge(scene);
}

/** So far from the front one doesn't see the floor any more. */
const FLAT = 0.995;
/** The floor and the wall, with as few lines on them as one needs. */
function drawRoom(scene: Scene): void {
  const { pen, stage, pose, ink, much, high, times, levels, isNight } = scene;
  const [start, end, near, wall] = [
    ...[-stage.wide / 2, stage.wide / 2],
    ...[-stage.edge * (1 - pose.front), wallOf(scene)],
  ] as const;
  const seen = (part: number): Color => faded(ink, part * much);
  if (pose.front < FLAT) {
    const lies = 1 - pose.front;
    const [upper, lower] = [wall, near].map((z): Spot[] => [
      [start, 0, z],
      [end, 0, z],
    ]) as [Spot[], Spot[]];
    const glass = { ink: seen(0.02 * lies), until: seen(0.055 * lies), covers: isNight ? 0 : 1 };
    pen.sheet(upper, lower, glass);
    for (const x of times) {
      pen.beam([x, 0, near], [x, 0, wall], { ink: seen(0.13 * lies), until: seen(0.04 * lies) });
    }
  }
  for (const level of levels) {
    pen.beam([start, level * high, wall], [end, level * high, wall], { ink: seen(0.09) });
  }
  pen.beam([start, 0, wall], [end, 0, wall], { ink: seen(0.18) });
}
/** What is usual, and all lanes together. */
function drawWall(scene: Scene): void {
  const { pen, side, stage, pose, laid, high, much, sum, isNight } = scene;
  const { given, lines, usual, isSum } = side;
  const [xs, wall] = [lines.moments.map(acrossAt(side, stage)), wallOf(scene)];
  const [seen, covers] = [much * pose.others, isNight ? 0 : 1];
  const spot = (k: number, y: number): Spot => [xs[k] ?? 0, y, wall];
  if (usual && seen > 0) {
    const across = usual.moments.map(acrossAt(side, stage));
    const edge = (way: 0 | 1): readonly (Spot | undefined)[] =>
      usual.band.map(
        (one, k) =>
          one && [across[k] ?? 0, (Math.min(given.most, one[way]) / given.most) * high, wall],
      );
    const band = { ink: faded(sum, 0.2 * seen), until: faded(sum, 0.08 * seen), covers };
    pen.sheet(edge(1), edge(0), band);
  }
  const own = seen * (1 - pose.stacked);
  if (isSum && own > 0) {
    const upper = laid.sum.map((y, k) => (y === undefined ? undefined : spot(k, y)));
    const lower = upper.map((_, k) => spot(k, 0));
    pen.sheet(upper, lower, { ink: faded(sum, 0.1 * own), until: faded(sum, 0), covers });
    const shines = { glow: isNight ? 4 : 0, shine: SHINE };
    pen.line(upper, { ink: faded(sum, 0.6 * own), thick: 1.5, ...shines });
  }
}

/** How much of its color the area below a line has at its upper edge. Glass in space is weaker when there's another day behind it. */
const [GLASS, PALER] = [0.42, 0.3];
interface Line {
  readonly ink: Color;
  readonly z: number;
  /** How much one sees of it. */
  readonly much: number;
  /** Somebody has chosen it. */
  readonly isBright: boolean;
  /** How much one sees of the area below it. */
  readonly full?: number;
  readonly thick?: number;
}
function drawLane(scene: Scene, n: number, z: number): void {
  const { side, pose, laid, chosen, much, stage } = scene;
  const heights = laid.lanes[n];
  const seen = much * (chosen === undefined || chosen === n ? 1 : pose.others);
  const ink = side.inks[n];
  if (!heights || ink === undefined || seen < 0.01) {
    return;
  }
  const isBright = chosen === n;
  // Days that lie over each other from the front are lines only, or one would hide the other.
  const full = side.isSum || isBright ? 1 : Math.min(1, pose.apart * 1.5);
  // What is further back is a bit thinner.
  const thinner = (0.6 * n * (1 - pose.front)) / side.given.lanes.length;
  drawLine(scene, heights, { ink, z, much: seen, isBright, full, thick: 2.3 - thinner });
  drawDots(scene, heights, { ink, z, much: seen });
  const [end, lift = 0] = [heights.top.at(-1), scene.lifts[n]];
  if (end !== undefined && Math.abs(lift) > 2) {
    const right = stage.wide / 2;
    const thread = { ink: faded(scene.ink, 0.35 * seen) };
    scene.pen.beam([right + 5, end, z], [right + 15, end + lift, z], thread);
  }
}
/** The area below a line, and the line on it. */
function drawLine(scene: Scene, { foot, top }: Heights, line: Line): void {
  const { pen, side, stage, pose, ground, isNight } = scene;
  const { ink, z, much, isBright, full = 1, thick = 2.3 } = line;
  const xs = side.lines.moments.map(acrossAt(side, stage));
  const at = (k: number, y: number): Spot => [xs[k] ?? 0, y, z];
  const upper = top.map((y, k) => (y === undefined ? undefined : at(k, y)));
  const lower = foot.map((y, k) => at(k, y));
  const mixed = (part: number, seen: number): Color =>
    faded(mixColor(ground | 255, ink, part) >>> 0, seen * full * much);
  if (full > 0) {
    drawShimmer(scene, upper, line);
    const bottom = 0.07 + 0.2 * pose.stacked;
    const glass = { ink: mixed(side.isSum ? GLASS : PALER, 0.93), until: mixed(bottom, 0.86) };
    pen.sheet(upper, lower, glass);
  }
  const right = stage.wide / 2;
  const thin = faded(scene.ink, 0.12 * much * (1 - pose.stacked));
  pen.beam([-right, 0, z], [right, 0, z], { ink: thin });
  pen.line(upper, {
    ink: faded(brightOf(ink, isNight), much),
    thick: thick + (isBright ? 0.4 : 0),
    glow: isNight ? (isBright ? 15 : 12) - 7 * pose.front : 0,
    shine: SHINE,
  });
}
/** What the floor shows of a line is only a shimmer. So a few pieces are enough. */
const FEWER = 5;
function drawShimmer(
  { pen, pose, isNight }: Scene,
  upper: readonly (Spot | undefined)[],
  line: Line,
): void {
  const seen = 0.1 * line.much * (1 - pose.stacked) * (1 - pose.front);
  if (!isNight || seen < 0.004) {
    return;
  }
  const few = upper.filter((_, k) => k % FEWER === 0 || k === upper.length - 1);
  const mirrored = (by: number): readonly (Spot | undefined)[] =>
    few.map((spot) => spot && [spot[0], spot[1] * by, spot[2]]);
  pen.sheet(mirrored(0), mirrored(-0.36), {
    ink: faded(line.ink, seen),
    until: faded(line.ink, 0),
    covers: 0,
  });
}
/** A round dot with a rim in the color of the page, so one sees it on any line. */
function drawDot(
  { pen, ground, isNight }: Scene,
  at: Spot,
  size: number,
  ink: Color,
  much: number,
): void {
  pen.beam(at, at, { ink: faded(ground | 255, much), thick: size + 4 });
  pen.beam(at, at, { ink: faded(ink, much), thick: size, glow: isNight ? size : 0, shine: SHINE });
}
/** Where the plane cuts a line, and the newest value at its end. */
function drawDots(scene: Scene, heights: Heights, { ink, z, much }: Omit<Line, "isBright">): void {
  const { side, stage, plane, hasEnds } = scene;
  const [from, to] = side.lines.window;
  const end = heights.top.at(-1);
  if (hasEnds && end !== undefined) {
    drawDot(scene, [stage.wide / 2, end, z], 5, ink, much);
  }
  if (plane !== undefined) {
    const moment = from + (plane / stage.wide + 0.5) * (to - from);
    const y = heightAt(side, heights, moment);
    if (y !== undefined) {
      drawDot(scene, [plane, y, z], 8, ink, much);
    }
  }
}
/** A piece of the plane, between two depths. */
function drawPlane(
  { pen, plane, high, pose, ink, much, isNight }: Scene,
  near: number,
  far: number,
): void {
  if (plane === undefined || far - near < 0.5) {
    return;
  }
  const top = topOf(high, pose.front);
  const seen = (part: number): Color => faded(ink, part * much);
  const edge = (y: number): readonly [Spot, Spot] => [
    [plane, y, far],
    [plane, y, near],
  ];
  const glass = { ink: seen(0.13), until: seen(0.04), covers: isNight ? 0 : 1 };
  pen.sheet(edge(top), edge(0), glass);
  pen.beam(...edge(top), { ink: seen(0.45) });
  pen.beam(...edge(0), { ink: seen(0.4) });
}
/** The bright edge of the plane, which is where the mouse is. It stands in front of everything. */
function drawEdge(scene: Scene): void {
  const { pen, plane, high, ink, much, stage, pose, isNight } = scene;
  if (plane === undefined) {
    return;
  }
  const near = -stage.edge * (1 - pose.front);
  drawPlane(scene, near, 0);
  const light = { thick: 1.3, glow: isNight ? 5 : 0, shine: SHINE };
  pen.beam([plane, 0, near], [plane, topOf(high, pose.front), near], {
    ink: faded(ink, 0.95 * much),
    ...light,
  });
}
