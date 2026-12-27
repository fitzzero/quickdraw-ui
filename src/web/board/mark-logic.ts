// What is selected, and how the row or the column works in which it stands. A plain line stands beside a box that is as large as
// its content, one with a number beside a box that has one, and a spring beside whatever takes the rest. Between them one sees
// the room that the look leaves, and an arrow goes through the room that nobody takes.
import { cellAt } from "#board/lay";
import { end, other, start, type Way } from "#board/rect";
import type { One, Span } from "#board/why";
import type { Color, Letters } from "#skin/skin";
import { Along } from "#web/board/along";
import { faded } from "#web/board/ink";
import { type Axes, edgeOf, levelOf, type Logic, logicOn, THICK } from "#web/board/logic";
import { markPicked } from "#web/board/mark-picked";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

/** So far beside the boxes their lines stand, and the middle of the ring around the selected one. */
const [LINE, RING] = [3, 2];
/** How much one sees of the lines, and of the room between two boxes. */
const [QUIET, FAINT] = [0.5, 0.07];
/** So long is the bar by which one pulls an edge. */
const GRIP = 18;
/** So far behind the lines the words for what sticks out stand. */
const AWAY = 12;
/** What a press does stands further away, because a mouse covers what is right below it, and to its right. */
const CLEAR = [26, 18] as const;

export function markLogic(over: Over, surface: Surface, letters: Letters): void {
  const logic = logicOn(surface);
  if (logic) {
    markLines(over, surface, logic, letters);
  }
  const one = logic && ringedIn(surface, logic);
  markPicked(over, surface, letters, (what) => {
    if (logic && one) {
      markInRing(over, logic, one, { letters, what });
    }
  });
}
/** The selected box, when its ring runs along where the lines are. A smaller one has a line of its own, as all others have. */
function ringedIn({ act, picked }: Surface, { sheet, why, axes }: Logic): One | undefined {
  const own = act || picked === undefined ? undefined : sheet.glide.pathOf(picked);
  return why.ones.find(({ kid }) => {
    const far = edgeOf(why) - end(kid.rect, other(axes.way));
    return kid.path === own && far * axes.zoom < 1;
  });
}
function markLines(over: Over, surface: Surface, logic: Logic, letters: Letters): void {
  const { sheet, why, axes, free, names } = logic;
  const [picked, ruled] = [surface.picked, surface.rule?.path].map(
    (path) => path && sheet.glide.pathOf(path),
  );
  const { hand, ink, raised } = over.tint;
  const pen = new Along(over, axes.way);
  const [edge, ground] = [axes.across(edgeOf(why)), groundOf(logic)];
  const silent = new Set([ringedIn(surface, logic), pulledIn(surface, logic)]);
  const lined = why.ones.filter(
    (one) => !silent.has(one) && free.has(one) && isSeen(over, axes, one),
  );
  hideEdge(pen, logic, [...lined, ...why.rooms.filter(({ is }) => is === "push")], ground);
  markRooms(over, pen, logic, edge + LINE);
  for (const one of lined) {
    const { path } = one.kid;
    const color = path === picked || path === ruled ? hand : faded(ink, QUIET);
    markLine(pen, logic, one, { letters, color, ground });
  }
  // The names on the edges there stay on top.
  for (const cell of names) {
    over.name(sheet, cell);
  }
  const one = why.ones.find(({ kid }) => kid.path === ruled);
  if (surface.rule && one) {
    const at = [axes.along((one.from + one.to) / 2), edge + CLEAR[axes.way]] as const;
    pen.tag(surface.rule.says.join(" → "), at, letters, hand, raised);
  }
  markOut(over, pen, logic, letters);
}
const longOf = ({ pane }: Over, { way }: Axes): number => (way === 0 ? pane.wide : pane.high);
/** Whether any of it is in the window. A list can be much longer than that. */
const isSeen = (over: Over, axes: Axes, { from, to }: Span): boolean =>
  axes.along(to) > 0 && axes.along(from) < longOf(over, axes);
/** While somebody pulls an edge of a box, the hand itself says how long it is. */
function pulledIn({ act }: Surface, { why }: Logic): One | undefined {
  const pulled = act?.held ? undefined : act?.ghosts.find(({ box }) => box)?.box;
  return why.ones.find(({ kid }) => kid.path === pulled);
}
interface Look {
  readonly letters: Letters;
  readonly color: Color;
  /** What lies behind it. */
  readonly ground: Color;
}
function markLine(pen: Along, logic: Logic, one: One, { letters, color, ground }: Look): void {
  const { why, axes } = logic;
  const [from, to] = [axes.along(one.from), axes.along(one.to)];
  const line = axes.across(edgeOf(why)) + LINE;
  if (one.by === "rest") {
    pen.spring([from, to], line, color);
    return;
  }
  pen.length([from, to], line, color);
  if (one.by === "number") {
    // Up to the edge of the row nothing touches the ring around that.
    const most = axes.across(end(why.home.rect, other(axes.way)));
    const at = [(from + to) / 2, line - 0.5] as const;
    pen.number(numberOf(one, axes.way), at, letters, { ink: color, ground, most });
  }
}
/** The number that it says. While it's on its way there, that stays the same. */
const numberOf = ({ kid: { cell }, from, to }: One, way: Way): string =>
  `${Math.round(cell.size[way] >= 0 ? cell.size[way] : to - from)}`;
/** What lies behind the boxes. A row that nobody drew shows what is around it. */
function groundOf({ laid, why }: Logic): Color {
  const { page, means } = laid;
  for (let { at } = why.home.cell; at >= 0; at = cellAt(page, at).up) {
    const { fill } = cellAt(page, at).look;
    if (fill % 256 > 0) {
      return fill;
    }
  }
  return means.skin.paper.ground;
}
/** The room between the boxes, and the marks in it for how they stand. */
function markRooms(over: Over, pen: Along, { why, axes }: Logic, line: number): void {
  const { ink } = over.tint;
  const across = other(axes.way);
  const { rooms, ones, home } = why;
  const [top, bottom] = [start(home.inner, across), end(home.inner, across)];
  for (const { from, to, is } of rooms.filter((one) => isSeen(over, axes, one))) {
    const [first, last] = [axes.along(from), axes.along(to)];
    if (is === "push") {
      pen.arrow([first + 2, last - 2], line, faded(ink, QUIET));
    } else if (is === "gap") {
      pen.fill([first, last], [axes.across(top), axes.across(bottom)], faded(ink, FAINT));
      const half = (first + last) / 2;
      for (const [one, here] of [
        [ones.find((each) => each.to === from), [first + 1, half]],
        [ones.find((each) => each.from === to), [half, last - 1]],
      ] as const) {
        const level = one && levelOf(one, across);
        if (level !== undefined) {
          pen.line([here[0], here[1]], axes.across(level), faded(ink, QUIET));
        }
      }
    }
  }
}
/** Where these lines stand right on the edge of the row, they take its place. */
function hideEdge(pen: Along, { why, axes }: Logic, all: readonly Span[], ground: Color): void {
  const own = axes.across(end(why.home.rect, other(axes.way)));
  const far = own - axes.across(edgeOf(why));
  if (far > 1 && far < THICK) {
    for (const { from, to } of all) {
      pen.fill([axes.along(from), axes.along(to)], [own - 1.75, own + 0.75], ground);
    }
  }
}
/** More is in there than fits. The part that sticks out is marked right there, as far as one sees it. */
function markOut(over: Over, pen: Along, { why, axes }: Logic, letters: Letters): void {
  const { out } = why;
  if (out && isSeen(over, axes, out)) {
    const { hand, raised } = over.tint;
    const edge = axes.across(edgeOf(why));
    const [from, to] = [
      Math.max(0, axes.along(out.from)),
      Math.min(longOf(over, axes), axes.along(out.to)),
    ];
    const says = `${Math.round(out.to - out.from)} too ${axes.way === 0 ? "wide" : "high"}`;
    pen.fill([from, to], [edge + LINE - 1, edge + LINE + 2], hand, 1.5);
    pen.tag(says, [(from + to) / 2, edge + AWAY], letters, hand, raised);
  }
}

// --- the ring of the selected box

/**
 * The spring goes below the bars by which one pulls an edge. A number stands beside them, or in their place where there's no
 * room for both.
 */
function markInRing(
  over: Over,
  logic: Logic,
  one: One,
  { letters, what }: { readonly letters: Letters; readonly what: "spring" | "number" },
): void {
  const { why, axes } = logic;
  const { hand: ink } = over.tint;
  const [pen, ground] = [new Along(over, axes.way), groundOf(logic)];
  const [from, to] = [axes.along(one.from), axes.along(one.to)];
  const line = axes.across(edgeOf(why)) + RING;
  if (what === "spring" && one.by === "rest") {
    const round = Math.min((to - from) / 4, 8 * axes.zoom);
    pen.fill([from + round, to - round], [line - 1.5, line + 1.5], ground);
    pen.spring([from + round, to - round], line, ink, { line: 1.75, isInRing: true });
  } else if (what === "number" && one.by === "number") {
    const says = numberOf(one, axes.way);
    const beside = (GRIP + pen.longOf(says, letters)) / 2 + 4;
    const middle = (from + to) / 2 + ((to - from) / 2 > beside * 2 ? beside : 0);
    pen.number(says, [middle, line], letters, { ink, ground, most: Number.POSITIVE_INFINITY });
  }
}
