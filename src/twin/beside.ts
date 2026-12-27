// Where a menu stands that belongs to a button, as CSS. It's the rule of src/engine/beside.ts once more, for a page on
// which nothing runs: a browser finds the same place by itself, and goes along when somebody scrolls. As soon as the page
// runs, it says the place in numbers. A browser stays on the side that it chose last, for as long as there's room, and
// the engine can't know which one that is.
import type { Way } from "#bones/place";
import { EDGE } from "#engine/beside";
import { type Cell, type Cells, leastOf, type Stand } from "#engine/page";

const px = (size: number): string => `${size}px`;
const rule = (where: string, says: readonly string[]): string => `${where}{${says.join(";")}}`;

/** The words for where something begins and ends in each direction, and for its place in the room between the two. */
const WORDS = [
  ["left", "right", "justify-self"],
  ["top", "bottom", "align-self"],
] as const;

/** The rules for the place and the size of something that stands at another box, and for that box. */
export function standRules(me: string, list: Cells, cell: Cell): string {
  const { stands = [], id } = cell;
  const names = stands.map(({ at }) => nameOf(list, at));
  const [first = "", ...others] = waysOf(cell, names);
  const tries = others.map((_, k) => `--b${id}-${k + 1}`);
  return [
    ...stands.map(({ at }, k) => rule(whereIs(list, at), [`anchor-name:${names[k]}`])),
    rule(me, [
      ...[`position-anchor:${names[0]}`, first],
      `position-try-fallbacks:${tries.join(",")}`,
      ...sizeOf(cell, names[0] ?? ""),
    ]),
    ...others.map((way, k) => rule(`@position-try ${tries[k]}`, [way])),
  ].join("\n");
}

const cellAt = ({ cells }: Cells, at: number): Cell => cells[at] as Cell;
/** A box in the rows of a list has the number that it has in there. */
function nameOf(list: Cells, [at, ...inner]: readonly number[]): string {
  const { id, rows } = cellAt(list, at ?? 0);
  return rows && inner.length > 0 ? nameOf(rows, inner) : `--b${id}`;
}
/** Nobody has pressed any row yet, so it's the first one. */
function whereIs(list: Cells, [at, ...inner]: readonly number[]): string {
  const { id, rows } = cellAt(list, at ?? 0);
  return rows && inner.length > 0 ? `.b${id}>.r:first-child ${whereIs(rows, inner)}` : `.b${id}`;
}

/** All the ways in which it can stand there. A browser takes the first one for which there is room. */
function waysOf(cell: Cell, names: readonly string[]): readonly string[] {
  const { stands = [], sits } = cell;
  const along = (way: Way): readonly string[] => {
    const k = stands.findIndex((one) => one.way === way);
    const [stand, name = names[0] ?? ""] = [stands[k], names[k]];
    return stand ? beyond(stand, name) : inLine(sits[way], way, name);
  };
  // On which side of its box it is comes first. Moving in from an edge always leaves it on that side.
  const [main, other] = stands[0]?.way === 0 ? ([0, 1] as const) : ([1, 0] as const);
  const ways = along(main).flatMap((one) => along(other).map((two) => `${one};${two}`));
  return ways.slice(0, MOST);
}
/** Every browser tries at least five more. */
const MOST = 6;

const edge = px(EDGE);
/** On the side that somebody has drawn, on the other one, or over its box, as far in as it has to be. */
function beyond({ way, isAfter, by }: Stand, name: string): readonly string[] {
  const [start, end, self] = WORDS[way];
  const from = (side: string): string => `max(${edge},calc(anchor(${name} ${side}) + ${px(by)}))`;
  const after = `${start}:${from(end)};${end}:${edge};${self}:start`;
  const before = `${start}:${edge};${end}:${from(start)};${self}:end`;
  const over = `${start}:${edge};${end}:${edge};${self}:${isAfter ? "end" : "start"}`;
  return isAfter ? [after, before, over] : [before, after, over];
}
/** In line with its box, or as far in as it has to be. In the middle, a browser does the second by itself. */
function inLine(sits: Cell["sits"][Way], way: Way, name: string): readonly string[] {
  const [start, end, self] = WORDS[way];
  const at = (side: string): string => `max(0px,anchor(${name} ${side}))`;
  const near = (side: string): string => `clamp(0px,anchor(${name} ${side}),${edge})`;
  if (sits === "middle") {
    return [`${start}:${near(start)};${end}:${near(end)};${self}:anchor-center`];
  }
  return sits === "end"
    ? [
        `${start}:${near(start)};${end}:${at(end)};${self}:end`,
        `${start}:${near(start)};${end}:0px;${self}:start`,
      ]
    : [
        `${start}:${at(start)};${end}:${near(end)};${self}:start`,
        `${start}:0px;${end}:${near(end)};${self}:end`,
      ];
}

/** As large as what is in it, below or above its box at least as wide as that, and never larger than what it lies on. */
function sizeOf(cell: Cell, name: string): readonly string[] {
  const { box, size, stands = [], rows } = cell;
  const [wide, high] = [leastOf(cell, 0), leastOf(cell, 1)];
  const isLoose = box.kind === "field" && !cell.holds;
  const isOpen = (rows?.cells[0] ?? cell).size[0] < 0 && stands.every(({ way }) => way === 1);
  const least = isOpen ? `max(${px(wide)},min(100%,anchor-size(${name} width)))` : px(wide);
  return [
    // A browser gives a field a width of its own, which no drawing knows about.
    `width:${size[0] >= 0 ? px(size[0]) : isLoose ? px(wide) : "max-content"}`,
    ...[`min-width:${least}`, `max-width:calc(100% - ${px(EDGE * 2)})`],
    ...(size[1] >= 0 ? [`height:${px(size[1])}`] : []),
    ...[`min-height:${px(high)}`, `max-height:calc(100% - ${px(EDGE * 2)})`],
  ];
}
