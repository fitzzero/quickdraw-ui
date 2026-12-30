// How an arrow looks: a line with round corners, and a head at its end. From afar, both get thinner.
import { between, type Point } from "#board/rect";
import { longOf, type Path, partOf } from "#board/route";
import { onPane } from "#board/view";
import type { Color } from "#skin/skin";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";

interface Look {
  readonly line?: number;
  readonly color?: Color;
  /** So far from its beginning, and so far before its end, one shall see less of it, in pixels of the board. */
  readonly quiet?: readonly [begin: number, end: number];
  /** So far from its box it begins, and so far before the other one it ends, in the same pixels. */
  readonly apart?: readonly [begin: number, end: number];
  /** So much of all that is drawn so far, from 0 to 1. Its head goes along. */
  readonly drawn?: number;
}
/** So much one still sees there. */
const QUIET = 0.4;
/** So far away is whatever of a shape nobody shall see. */
const AWAY = 20;

/** From 0 when pages are ~27 px wide (`zoom <= 0.07`) to 1 at readable distance (`zoom >= 0.3`). */
export const arrowNearOf = (zoom: number): number => Math.min(1, Math.max(0, (zoom - 0.07) / 0.23));

export function drawArrow(over: Over, path: Path, look: Look = {}): void {
  const { color = over.tint.hand, quiet = [0, 0], apart = [0, 0], drawn = 1 } = look;
  const near = arrowNearOf(over.view.zoom);
  const line = look.line === undefined ? 1 + near : 1.75 + (look.line - 1.75) * near;
  const headSize = look.line === undefined ? 3.5 + 4.5 * near : 5 + 3 * near;
  const roundSize = 3 + 3 * near;
  const [begin, end] = quiet;
  const [long, pale] = [longOf(path), faded(color, QUIET)];
  const [first, last] = [apart[0], long - apart[1]];
  const tip = first + (last - first) * drawn;
  const seen = (from: number, to: number): Path =>
    partOf(path, Math.max(first, from), Math.min(to, tip));
  drawLine(over, seen(0, begin), line, roundSize, pale);
  drawLine(over, seen(begin, long - end), line, roundSize, color);
  drawLine(over, seen(long - end, long), line, roundSize, pale);
  const isPale = tip < begin || tip > long - end;
  drawHead(over, tip < long ? seen(0, long) : path, line, headSize, isPale ? pale : color);
}
function drawLine(over: Over, path: Path, line: number, roundSize: number, color: Color): void {
  const way = path.map((point) => onPane(over.view, over.pane, point));
  const [first, last] = [way[0], way.at(-1)];
  if (!first || !last) {
    return;
  }
  // A straight one has a corner as well, right where it begins.
  const corners = way.length > 2 ? way.slice(1, -1) : [first];
  // From a corner it goes halfway to the next one. So its two ends count as twice as far away.
  const twice = ([ax, ay]: Point, [bx, by] = first): Point => [ax * 2 - bx, ay * 2 - by];
  const ends = [twice(first, corners[0]), ...corners, twice(last, corners.at(-1))];
  for (const [k, corner] of corners.entries()) {
    const [one, two] = [ends[k], ends[k + 2]] as [Point, Point];
    const to: Point = [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2];
    drawCorner(over, corner, to, roundSize, { line, edge: color });
  }
}
/** A corner, with one piece that goes from it across, and one that goes down. */
function drawCorner(
  over: Over,
  [x, y]: Point,
  to: Point,
  roundSize: number,
  look: { readonly line: number; readonly edge: Color },
): void {
  const [wide, high] = [Math.abs(to[0] - x), Math.abs(to[1] - y)];
  const [right, down] = [Math.sign(to[0] - x) || 1, Math.sign(to[1] - y) || 1];
  const half = look.line / 2;
  const at = (far: number): Point => [
    x + right * Math.max(wide + far, half),
    y + down * Math.max(high + far, half),
  ];
  const from: Point = [x - right * half, y - down * half];
  const round = Math.min(roundSize, wide, high) + half;
  over.part(between(from, at(0)), between(from, at(AWAY)), { ...look, round });
}
function drawHead(over: Over, path: Path, line: number, headSize: number, edge: Color): void {
  const [before, tip] = path.slice(-2);
  if (!before || !tip) {
    return;
  }
  const [x, y] = onPane(over.view, over.pane, tip);
  const [across, down] = [Math.sign(tip[0] - before[0]), Math.sign(tip[1] - before[1])];
  // Of a cross, one only sees the part before its middle.
  const head = between(
    [x - (across * headSize || headSize), y - (down * headSize || headSize)],
    [x + (across || headSize), y + (down || headSize)],
  );
  const cross = { x: x - AWAY, y: y - AWAY, wide: AWAY * 2, high: AWAY * 2 };
  over.part(head, cross, { line, edge, isCrossed: true });
}
