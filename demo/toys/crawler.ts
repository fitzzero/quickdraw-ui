// A caterpillar that crawls around the first toys: over one, below the next, and so on. Two sketches draw it. One lies behind the page,
// so the toys hide it, and the other one lies on top. Both ask where the toys are, so it stays with them when somebody scrolls.
import { type Color, isDark } from "@fitzzero/quickdraw-ui/skin";
import {
  faded,
  type Pencil,
  type Point,
  type Rect,
  type Sketch,
  sketch,
  type SketchRoom,
} from "@fitzzero/quickdraw-ui/sketch";

/** It goes around so many toys. */
const TOYS = 3;
const [THICK, LONG, STEP] = [15, 148, 4];
/** So many pixels it gets ahead in a second, and it bends so far to both sides, once on so many pixels. */
const [SPEED, BENDS, WAVE] = [38, 5, 58];
/** For whoever wants less motion, and on paper, so much of it is below the second toy, and the rest lies on the third one. */
const BELOW = 49;
const [GREEN, LIME, HEAD, DARK] = [0x4f9a3aff, 0xa9cf4bff, 0xd8472fff, 0x22201cff];

/** A way around them: down on one side and up on the other, with a round turn at both ends. `at` counts in pixels along it. */
function wayAround(toys: readonly Rect[]): { long: number; pointAt: (at: number) => Point } {
  const [first, last] = [toys[0], toys.at(-1)] as [Rect, Rect];
  const middleOf = ({ y, high }: Rect): number => y + high / 2;
  const [top, base] = [middleOf(first), middleOf(last)];
  const [x, far] = [first.x + first.wide * 0.55, first.wide * 0.11];
  const [side, turn] = [base - top, Math.PI * far];
  const long = 2 * (side + turn);
  // It has bent just as far when it comes around.
  const waves = Math.round(long / WAVE) * 2 * Math.PI;
  const pointAt = (away: number): Point => {
    const at = ((away % long) + long) % long;
    const off = far + BENDS * Math.sin((at / long) * waves);
    if (at < side) {
      return [x - off, top + at];
    }
    if (at < side + turn) {
      const angle = (at - side) / far;
      return [x - off * Math.cos(angle), base + off * Math.sin(angle)];
    }
    if (at < 2 * side + turn) {
      return [x + off, base - (at - side - turn)];
    }
    const angle = (at - 2 * side - turn) / far;
    return [x + off * Math.cos(angle), top - off * Math.sin(angle)];
  };
  return { long, pointAt };
}
/** Whether it's below the toys here. In the middle between two of them, it goes from one side to the other. */
function isBelow(toys: readonly Rect[], [, y]: Point): boolean {
  const next = toys.findIndex((toy, k) => {
    const after = toys[k + 1];
    return after === undefined || y < (toy.y + toy.high + after.y) / 2;
  });
  return next % 2 === 1;
}

/** All of it, from its tail to its head, and whether each point is on the way below a toy. */
interface Crawler {
  readonly points: readonly Point[];
  readonly isHidden: readonly boolean[];
}
/** Where the one on top has drawn it, for the browser tests. */
export let seen: Crawler = { points: [], isHidden: [] };
function crawlerAt({ time, isCalm, rectOf }: SketchRoom): Crawler {
  const toys = Array.from({ length: TOYS }, (_, id) => rectOf("Toy", id)).filter(
    (toy) => toy !== undefined,
  );
  if (toys.length < TOYS) {
    return { points: [], isHidden: [] };
  }
  const { pointAt } = wayAround(toys);
  const [first, second] = toys as [Rect, Rect];
  // Toys get higher with larger letters.
  const still = second.y + second.high - first.y - first.high / 2 - BELOW;
  const ahead = isCalm ? still : still + (time / 1000) * SPEED;
  const points = Array.from({ length: LONG / STEP + 1 }, (_, k) => pointAt(ahead + k * STEP));
  return { points, isHidden: points.map((point) => isBelow(toys, point)) };
}

function draw(pen: Pencil, room: SketchRoom, isBehind: boolean): void {
  const { points, isHidden } = crawlerAt(room);
  seen = isBehind ? seen : { points, isHidden };
  const own = points.map((point, k) => (isHidden[k] === isBehind ? point : undefined));
  const { paper } = room;
  const shade = faded(paper.shadow ?? paper.ink, isDark(paper) ? 0.7 : 0.42);
  const moved = own.map((point): Point | undefined => point && [point[0] + 4, point[1] + 6]);
  pen.line(moved, { ink: shade, thick: 0, glow: THICK, shine: 0.7, covers: 1 });
  pen.line(own, { ink: GREEN, until: LIME, thick: THICK, deep: 1 });
  const [neck, head] = [points.at(-2), own.at(-1)];
  if (neck && head) {
    face(pen, neck, head);
  }
}
/** Its head is a ball, with two eyes that look where it goes. */
function face(pen: Pencil, [fromX, fromY]: Point, [x, y]: Point): void {
  const far = Math.hypot(x - fromX, y - fromY) || 1;
  const [across, down] = [(x - fromX) / far, (y - fromY) / far];
  const ball = ([atX, atY]: Point, thick: number, ink: Color): void =>
    pen.beam([atX, atY], [atX, atY], { ink, thick, deep: 1 });
  ball([x, y], THICK + 5, HEAD);
  for (const side of [1, -1]) {
    ball([x + across * 4 - down * 5 * side, y + down * 4 + across * 5 * side], 4.5, DARK);
  }
}

export const crawler = (isBehind: boolean): Sketch =>
  sketch(
    isBehind ? "" : "A caterpillar that crawls over the toys and below them",
    (pen, room) => draw(pen, room, isBehind),
    { key: "crawler" },
  );
