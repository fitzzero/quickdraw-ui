// How an arrow looks: a line with round corners, and a head at its end. However far away one is, it's always as thick.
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
}
/** So much one still sees there. */
const QUIET = 0.4;
/** How round its corners are, and how long its head is. So far away is whatever of a shape nobody shall see. */
const [ROUND, HEAD, AWAY] = [6, 8, 20];

export function drawArrow(over: Over, path: Path, look: Look = {}): void {
  const { line = 2, color = over.tint.hand, quiet = [0, 0] } = look;
  const [begin, end] = quiet;
  const [long, pale] = [longOf(path), faded(color, QUIET)];
  drawLine(over, partOf(path, 0, begin), line, pale);
  drawLine(over, partOf(path, begin, long - end), line, color);
  drawLine(over, partOf(path, long - end, long), line, pale);
  drawHead(over, path, line, end > 0 ? pale : color);
}
function drawLine(over: Over, path: Path, line: number, color: Color): void {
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
    drawCorner(over, corner, to, { line, edge: color });
  }
}
/** A corner, with one piece that goes from it across, and one that goes down. */
function drawCorner(
  over: Over,
  [x, y]: Point,
  to: Point,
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
  const round = Math.min(ROUND, wide, high) + half;
  over.part(between(from, at(0)), between(from, at(AWAY)), { ...look, round });
}
function drawHead(over: Over, path: Path, line: number, edge: Color): void {
  const [before, tip] = path.slice(-2);
  if (!before || !tip) {
    return;
  }
  const [x, y] = onPane(over.view, over.pane, tip);
  const [across, down] = [Math.sign(tip[0] - before[0]), Math.sign(tip[1] - before[1])];
  // Of a cross, one only sees the part before its middle.
  const head = between(
    [x - (across * HEAD || HEAD), y - (down * HEAD || HEAD)],
    [x + (across || HEAD), y + (down || HEAD)],
  );
  const cross = { x: x - AWAY, y: y - AWAY, wide: AWAY * 2, high: AWAY * 2 };
  over.part(head, cross, { line, edge, isCrossed: true });
}
