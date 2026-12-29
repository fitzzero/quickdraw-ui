// The parts of a whole at one moment, as a ring that lies in space. The one that somebody has chosen rises out of it.
import { brightOf, inksIn, SHINE } from "#chart/inks";
import { penThrough, type SpacePen } from "#scene/pen";
import { flowing } from "#chart/flow";
import { type ChartWhole, wholeOf } from "#chart/whole";
import type { Point, Spot } from "#engine/shape";
import type { Sketch } from "#engine/sketch";
import { cameraOf, type Eye } from "#scene/eye";
import { faded, mixColor } from "#skin/mix";
import type { Color, Paper } from "#skin/skin";

/** One looks at it from above, by so many degrees. */
const ABOVE = 38;
/** How wide it is inside and outside, how high, and by how much a part rises: all of it as parts of how wide it can be. */
const [INNER, OUTER, HIGH, RISES] = [0.31, 0.43, 0.06, 0.075];
/** From one part to the next one, as a part of the whole way around. */
const GAP = 0.004;
/** So many flat pieces make it round. */
const PIECES = 96;
/** What nobody has chosen is still there. */
const PALE = 0.35;

/** A part of the ring, from one place on the way around to another. */
interface Arc {
  readonly from: number;
  readonly to: number;
  readonly ink: Color;
  /** So high it has risen. */
  readonly up: number;
  readonly much: number;
}
/** All in pixels. */
interface Sizes {
  readonly inner: number;
  readonly outer: number;
  readonly high: number;
}
/** Where a place on the way around is. It begins at the back, and goes to the right. */
const spotAt = (at: number, far: number, y: number): Spot => {
  const angle = at * 2 * Math.PI;
  return [Math.sin(angle) * far, y, Math.cos(angle) * far];
};
const stepsOf = ({ from, to }: Arc): readonly number[] => {
  const count = Math.max(1, Math.ceil((to - from) * PIECES));
  return Array.from({ length: count + 1 }, (_, k) => from + ((to - from) * k) / count);
};

export function ring(whole: ChartWhole): Sketch {
  const { ids, shares, inks, key } = wholeOf(whole);
  const rises = ids.map((id) => (id === whole.chosen ? 1 : 0));
  // One that isn't among them, such as out of an old address, makes nobody else pale.
  const isChosen = rises.some((up) => up === 1);
  return flowing(whole.says ?? "", {
    ...{ ids, numbers: [...shares, ...rises], key: `ring ${key} ${isChosen}` },
    draw: (pen, { wide, high, paper }, numbers) => {
      const size = Math.min(wide, high * 1.45);
      const middle: Point = [wide / 2, high * 0.54];
      const far = size * 5;
      const eye: Eye = { turn: 0, above: ABOVE, far, lens: far, at: [0, 0, 0], middle };
      const pencil = penThrough(pen, cameraOf(eye));
      const sizes = { inner: size * INNER, outer: size * OUTER, high: size * HIGH };
      const arcs = arcsOf(inks(paper), numbers, {
        isChosen,
        rises: size * RISES,
        paper,
      });
      drawRing({ pen: pencil, paper, ...sizes }, arcs);
    },
  });
}
function arcsOf(
  inks: readonly { readonly ink: Color }[],
  numbers: readonly number[],
  {
    isChosen,
    rises,
    paper,
  }: { readonly isChosen: boolean; readonly rises: number; readonly paper: Paper },
): readonly Arc[] {
  let at = 0;
  const arcs = inks.flatMap(({ ink }, k): Arc[] => {
    const [share = 0, up = 0] = [numbers[k], numbers[inks.length + k]];
    const from = at;
    at += share;
    const much = isChosen ? PALE + (1 - PALE) * up : 1;
    const to = Math.min(1, from + share) - GAP;
    return to > from + GAP ? [{ from: from + GAP, to, ink, up: up * rises, much }] : [];
  });
  // What is left of the most is there as well, without a color.
  const left: Arc = { from: at + GAP, to: 1 - GAP, ink: faded(paper.ink, 0.35), up: 0, much: 1 };
  return left.to > left.from ? [...arcs, left] : arcs;
}
/** The part of a way around that somebody sees from there: with `isFront`, what is nearer than the middle. */
function halvesOf(steps: readonly number[], isFront: boolean): readonly (readonly number[])[] {
  const isIn = (at: number): boolean => Math.cos(at * 2 * Math.PI) < 0 === isFront;
  const runs: number[][] = [];
  for (const [k, at] of steps.entries()) {
    const last = steps[k - 1];
    if (last !== undefined && isIn((last + at) / 2)) {
      const run = runs.at(-1);
      if (run && run.at(-1) === last) {
        run.push(at);
      } else {
        runs.push([last, at]);
      }
    }
  }
  return runs;
}
/** What a ring is drawn with. */
interface Tools extends Sizes {
  readonly pen: SpacePen;
  readonly paper: Paper;
}
/** So much of its color a part has here, on the ground of the page. */
const mixed = ({ paper }: Tools, { ink, much }: Arc, part: number): Color =>
  mixColor(paper.ground | 255, ink | 255, (part * much * (ink & 255)) / 255) >>> 0;
/**
 * Each surface of a part is one sheet, so one sees no joint in it. The front of the ring has its outside before everything, and
 * through the hole one sees the inside of what lies further back.
 */
function drawSide(tools: Tools, arc: Arc, isFront: boolean): void {
  const { pen, inner, outer, high } = tools;
  for (const run of halvesOf(stepsOf(arc), isFront)) {
    const [top, foot] = [high + arc.up, 0].map((y) =>
      run.map((at) => spotAt(at, isFront ? outer : inner, y)),
    );
    pen.sheet(top ?? [], foot ?? [], {
      ink: mixed(tools, arc, 0.5),
      until: mixed(tools, arc, 0.12),
    });
  }
}
/** The end of a part that has risen above its neighbors. One sees the one that looks to the front. */
function drawEnd(tools: Tools, arc: Arc): void {
  const { pen, inner, outer, high } = tools;
  for (const [at, isSeen] of [
    [arc.from, Math.sin(arc.from * 2 * Math.PI) < 0],
    [arc.to, Math.sin(arc.to * 2 * Math.PI) > 0],
  ] as const) {
    if (isSeen && arc.up > 0.5) {
      const edge = (y: number): readonly Spot[] => [spotAt(at, inner, y), spotAt(at, outer, y)];
      const glass = { ink: mixed(tools, arc, 0.6), until: mixed(tools, arc, 0.3) };
      pen.sheet(edge(high + arc.up), edge(high), glass);
    }
  }
}
function drawTop(tools: Tools, arc: Arc): void {
  const { pen, paper, inner, outer, high } = tools;
  const edge = (far: number): readonly Spot[] =>
    stepsOf(arc).map((at) => spotAt(at, far, high + arc.up));
  const glass = { ink: mixed(tools, arc, 0.9), until: mixed(tools, arc, 0.66) };
  pen.sheet(edge(outer), edge(inner), glass);
  const { isNight } = inksIn(paper);
  const ink = faded(brightOf(arc.ink, isNight), arc.much);
  pen.line(edge(outer), { ink, thick: 1.5, glow: isNight ? 7 : 0, shine: SHINE });
}
/** What has risen covers what hasn't. So that comes first. */
function drawRing(tools: Tools, arcs: readonly Arc[]): void {
  for (const arc of arcs) {
    drawSide(tools, arc, false);
  }
  for (const arc of [...arcs].sort((one, other) => one.up - other.up)) {
    drawSide(tools, arc, true);
    drawEnd(tools, arc);
    drawTop(tools, arc);
  }
}
