// The arrows over the pages, with what they do. However far away one is, a line is always as thick, and words
// are always as large.
import { between, type Point } from "#board/rect";
import { type Path, partOf } from "#board/route";
import { onPane } from "#board/view";
import type { Letters } from "#skin/skin";
import { type Lead, leadsSeen, wordsOf } from "#web/board/arrows";
import type { Field } from "#web/board/field";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";
import { titleLetters } from "#web/board/titles";

export function markArrows(over: Over, surface: Surface, field: Field, words: Letters): void {
  const { hand, ground } = over.tint;
  const letters = titleLetters(words);
  const isMeant = ({ name }: Lead): boolean => name === surface.led || name === surface.hovered;
  const leads = leadsSeen(surface);
  // What the hand means lies on top, so one can read it wherever words lie over each other.
  for (const lead of [...leads.filter((one) => !isMeant(one)), ...leads.filter(isMeant)]) {
    const isOn = isMeant(lead);
    drawArrow(over, lead.path, isOn ? 3 : 2);
    const rect = wordsOf(surface, lead, (text) => over.wideOf(text, letters));
    if (rect && !field.isAt(lead.name)) {
      over.patch(rect, { fill: ground, edge: isOn ? hand : 0, round: 5 });
      over.words(lead.does, letters, [rect.x + 6, rect.y - 1], hand);
    }
  }
}
/** How round its corners are, and how long its head is. So far away is whatever of a shape nobody shall see. */
const [ROUND, HEAD, AWAY] = [6, 8, 20];
/** `share` says how much of it is there, from its beginning: 0 is nothing, and 1 is all of it. */
export function drawArrow(over: Over, path: Path, line = 2, share = 1): void {
  const way = partOf(path, share).map((point) => onPane(over.view, over.pane, point));
  const [before, tip] = way.slice(-2);
  if (!before || !tip) {
    return;
  }
  const [x, y] = tip;
  // A straight one has a corner as well, right where it begins.
  const corners = way.length > 2 ? way.slice(1, -1) : [before];
  // From a corner it goes halfway to the next one. So its two ends count as twice as far away.
  const twice = ([ax, ay]: Point, [bx, by] = before): Point => [ax * 2 - bx, ay * 2 - by];
  const ends = [twice(way[0] ?? before, corners[0]), ...corners, twice(tip)];
  for (const [k, corner] of corners.entries()) {
    const [one, two] = [ends[k], ends[k + 2]] as [Point, Point];
    drawCorner(over, corner, [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2], line);
  }
  // Of a cross, one only sees the part before its middle.
  const [across, down] = [Math.sign(x - before[0]), Math.sign(y - before[1])];
  const head = between(
    [x - (across * HEAD || HEAD), y - (down * HEAD || HEAD)],
    [x + (across || HEAD), y + (down || HEAD)],
  );
  const cross = { x: x - AWAY, y: y - AWAY, wide: AWAY * 2, high: AWAY * 2 };
  over.part(head, cross, { line, isCrossed: true });
}
/** A corner, with one piece that goes from it across, and one that goes down. */
function drawCorner(over: Over, [x, y]: Point, to: Point, line: number): void {
  const [wide, high] = [Math.abs(to[0] - x), Math.abs(to[1] - y)];
  const [right, down] = [Math.sign(to[0] - x) || 1, Math.sign(to[1] - y) || 1];
  const at = (far: number): Point => [
    x + right * Math.max(wide + far, line / 2),
    y + down * Math.max(high + far, line / 2),
  ];
  const from: Point = [x - (right * line) / 2, y - (down * line) / 2];
  const round = Math.min(ROUND, wide, high) + line / 2;
  over.part(between(from, at(0)), between(from, at(AWAY)), { line, round });
}
