// Where a menu stands that belongs to a button, as CSS. It's for a page on which nothing runs, and for paper: a browser
// finds the place by itself, on the side that somebody has drawn or else on the other one, and moves it in from an edge.
// A page that runs says the place in numbers instead (src/web/stands.ts). A browser stays on the side that it chose last,
// for as long as there's room, and the engine can't know which one that is.
import type { Way } from "#bones/place";
import { EDGE, isAsWide, OPTIONS_CAP } from "#engine/beside";
import { type Cell, type Cells, isEntry, leastOf } from "#engine/page";

const px = (size: number): string => `${size}px`;
const rule = (where: string, says: readonly string[]): string => `${where}{${says.join(";")}}`;

/** For each direction: where something begins and ends, its place in the room between, and how it goes to the other side. */
const WORDS = [
  ["left", "right", "justify-self", "flip-inline"],
  ["top", "bottom", "align-self", "flip-block"],
] as const;

/** The rules for something that stands at another box, and the name by which it finds that box. */
export function standRules(me: string, list: Cells, cell: Cell): string {
  const { stands = [] } = cell;
  const names = stands.map(({ at }) => nameOf(list, at));
  const flips = stands.map(({ way }) => WORDS[way][3]);
  // Where it stands at two boxes, it can go to the other side of each, or of both.
  const tries = flips.length > 1 ? [...flips, flips.join(" ")] : flips;
  return [
    ...stands.map(({ at }, k) => rule(whereIs(list, at), [`anchor-name:${names[k]}`])),
    rule(me, [
      ...[`position-anchor:${names[0]}`, placeOf(cell, 0, names), placeOf(cell, 1, names)],
      `position-try-fallbacks:${tries.join(",")}`,
      ...sizeOf(cell),
    ]),
  ].join("\n");
}

function placeOf({ stands = [], sits }: Cell, way: Way, names: readonly string[]): string {
  const [start, end, self] = WORDS[way];
  const k = stands.findIndex((one) => one.way === way);
  const [stand, name] = [stands[k], names[Math.max(0, k)]];
  const at = (side: string, by = 0): string => `calc(anchor(${name} ${side}) + ${px(by)})`;
  if (stand) {
    return stand.isAfter
      ? `${start}:${at(end, stand.by)};${end}:${px(EDGE)};${self}:start`
      : `${start}:${px(EDGE)};${end}:${at(start, stand.by)};${self}:end`;
  }
  if (sits[way] === "middle") {
    return `${start}:0;${end}:0;${self}:anchor-center`;
  }
  return sits[way] === "end"
    ? `${start}:0;${end}:${at(end)};${self}:end`
    : `${start}:${at(start)};${end}:0;${self}:start`;
}

/** As large as what is in it, but never larger than what it lies on. */
function sizeOf(cell: Cell): readonly string[] {
  const [wide, high] = cell.size;
  const [least, lowest] = [px(leastOf(cell, 0)), px(leastOf(cell, 1))];
  // A browser gives a field a width of its own, which no drawing knows about.
  const own = isEntry(cell) ? least : "max-content";
  const most = `calc(100% - ${px(EDGE * 2)})`;
  const optionsCap = cell.look.high > 0 ? cell.look.high : OPTIONS_CAP;
  const cap = cell.holds && high >= 0 ? high : cell.isOptions ? optionsCap : -1;
  const limit = cap >= 0 ? `min(${px(cap)},${most})` : most;
  return [
    `width:${wide < 0 ? own : px(wide)}`,
    `min-width:${isAsWide(cell) ? `max(${least},min(100%,anchor-size(width)))` : least}`,
    `height:${high < 0 || cell.holds ? "auto" : px(high)}`,
    ...[`min-height:${lowest}`, `max-width:${most}`, `max-height:${limit}`],
  ];
}

/** By this name, a browser finds the box that something stands at. When several have the same, it takes the last one. */
export const anchorOf = ({ id }: Cell): string => `--b${id}`;
const cellAt = ({ cells }: Cells, at = 0): Cell => cells[at] as Cell;
/** A box in the rows of a list has the number that it has in there. */
function nameOf(list: Cells, [at, ...inner]: readonly number[]): string {
  const cell = cellAt(list, at);
  return cell.rows ? nameOf(cell.rows, inner) : anchorOf(cell);
}
/** Nobody has pressed any row yet, so it's the first one. */
function whereIs(list: Cells, [at, ...inner]: readonly number[]): string {
  const { id, rows } = cellAt(list, at);
  return rows ? `.b${id}>.r:first-child ${whereIs(rows, inner)}` : `.b${id}`;
}
