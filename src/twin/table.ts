// A table as CSS. While no code runs, all of its rows share one grid, and the browser itself finds out how wide a column is.
// In a page with many rows that takes longer than a picture may. So once code runs, each row is a grid of its own, and gets
// its columns as numbers (src/web/columns.ts).
//
// Both have the same tracks, so nothing moves when the one takes over from the other. What is between two columns is a track
// as well, and so is all the room beside them. So a column that isn't there takes no room, and no box needs a padding that
// some browsers would count twice.
import type { Sits } from "#bones/place";
import {
  fitsClampIn,
  isLow,
  type Measured,
  type Says,
  saysOf,
  spanOf,
  startOf,
  tellersIn,
} from "#engine/columns";
import { handsOf, type Part } from "#engine/given";
import { hasBar, padsOf } from "#engine/laying";
import {
  canSort,
  type Cell,
  type Cells,
  isHollow,
  isLifted,
  isRowList,
  isScroller,
  scrollsDown,
} from "#engine/page";
import { edgesOf, NO_ROWS, standingIn, type Stood } from "#engine/table";
import { BELOW, type RowsAt, SORTED } from "#twin/lists";

export { beyond } from "#engine/laying";
export type { RowsAt } from "#twin/lists";

const px = (size: number): string => `${size}px`;
const rule = (where: string, ...says: readonly string[]): string => `${where}{${says.join(";")}}`;

/** A table says this as long as its rows share one grid. */
export const SHARES = "data-grid";
/** The tracks of its columns, from the first one to the last. */
export const TRACKS = "--qd-cols";
/** So wide a table is inside at least. With less room, it scrolls to the side. */
export const LEAST = "--qd-least";
/** And so wide it is when nothing around it says how wide. */
export const WANTS = "--qd-wants";
/** How wide a scroll bar is. */
export const BAR = "--qd-bar";
/** How wide each box is that shares a column with others. While somebody asks how wide those want to be, it's `ASKED`. */
export const SHARE = "--qd-share";
export const ASKED = "minmax(min-content,1fr)";
/** How many columns a list in a row has. */
export const countOf = (list: number): string => `--qd-n${list}`;
/** Which one of them a row of that list has. */
export const NTH = "--qd-nth";
/** How wide a column is by the drawing. With larger letters, that's more. */
export const wideOf = (cell: number): string => `--qd-w${cell}`;

// --- the tracks

/** So many tracks stand before a box in a row of a table, without those beside all columns. */
function tracksBefore({ column }: Cell): string {
  const { nth = 0, lists = [] } = column ?? {};
  return lists.length === 0
    ? String(nth * 2)
    : `2*(${[nth, ...lists.map((list) => `var(${countOf(list)},0)`)].join(" + ")})`;
}
/** Where a box stands in its row. `around` is that row, or a list in it. */
export function placeInRow(cell: Cell, around: Cell): readonly string[] {
  const { column, id } = cell;
  if (isRowList(around)) {
    return [`grid-area:1/calc(2*var(${NTH},0) + 1)`];
  }
  if (column?.isShared) {
    return [];
  }
  const start = startIn(cell, around);
  return [
    `grid-area:1/${start}${isRowList(cell) ? `/auto/span calc(2*var(${countOf(id)},1) - 1)` : ""}`,
  ];
}
const startIn = (cell: Cell, { lined }: Cell): string => {
  const before = tracksBefore(cell);
  const first = (lined?.steps.length ?? 0) + 1;
  return /^\d+$/.test(before) ? String(first + Number(before)) : `calc(${before} + ${first})`;
};
/** The boxes of a row, those together that stand in one column. */
export function slotsOf(list: Cells, row: Cell): readonly (readonly [Cell, ...Cell[]])[] {
  const found = new Map<string, [Cell, ...Cell[]]>();
  for (const kid of kidsOf(list, row)) {
    const where = tracksBefore(kid);
    const others = found.get(where);
    if (others && kid.column?.isShared) {
      others.push(kid);
    } else {
      found.set(kid.column?.isShared ? where : `${where} ${kid.id}`, [kid]);
    }
  }
  return [...found.values()];
}
/** What several boxes of a row stand in that have one column. Those that are there share it. */
const sharedRules = (list: Cells, row: Cell): string =>
  slotsOf(list, row)
    .filter(([, ...others]) => others.length > 0)
    .map(([first]) =>
      rule(
        `.c${first.id}`,
        ...["display:grid", `grid:minmax(0,1fr)/auto-flow var(${SHARE},minmax(0,1fr))`],
        `column-gap:${px(row.look.gap)}`,
        `grid-area:1/${startIn(first, row)}`,
      ),
    )
    .join("");

/** What scrolls below the head of a table covers the padding around it. */
export const coverOf = ({ look: { padX, padY }, isBelow, foot = 0 }: Cell): readonly string[] =>
  isBelow ? [`margin:${px(-padY)} ${px(-padX)} ${px(-padY - foot)}`] : [];

// --- by which column the rows are sorted

const SIGNS = { up: "↑", down: "↓" };
/** What stands behind the words of a head. It takes no room, so nobody has to lay it out, and nothing moves when another one has it. */
export interface Sign {
  readonly says: string;
  /** How large it is, and how far from the last word. */
  readonly size: number;
  readonly far: number;
  /** So far the words make way for it, to where they begin. */
  readonly by: number;
}
/**
 * A column can be only as wide as its head, and then a sign behind the words would stand on the edge of that button. So words in the middle
 * go half a letter aside. Those of a link begin at the left, so they only go a little, and have a small one. All of it counts in
 * the size of the words, and `far` in that of the sign.
 */
const roomOf = ({ look }: Cell): Omit<Sign, "says"> =>
  look.middle ? { size: 1, far: 0.2, by: 0.5 } : { size: 0.7, far: 0.15, by: 0.2 };
/** The sign for the way in which code says that the rows are sorted, in pixels. */
export function signOf({ given }: Part, cell: Cell): Sign | undefined {
  const { sorted } = handsOf(given[cell.at]);
  if (!sorted || !canSort(cell)) {
    return undefined;
  }
  const [{ size, far, by }, letters] = [roomOf(cell), cell.look.words.size];
  const own = letters * size;
  return { says: SIGNS[sorted], size: own, far: own * far, by: letters * by };
}
/** The words stand one step further in for that. Without any of them, there is nothing that it could stand behind. */
function signRules(me: string, cell: Cell): string {
  const [{ size, far, by }, behind] = [roomOf(cell), ">.in:not(:empty)::after"];
  const sign = (which: string): string => `content:"${which}" / ""`;
  return [
    cell.clamp === undefined ? rule(`${me}>.in`, "display:block") : "",
    rule(`${me}[${SORTED}]>.in`, "position:relative", `inset-inline-start:${-by}em`),
    // Anything else would go into a line of its own where not even a letter has room.
    rule(
      `${me}[${SORTED}]${behind}`,
      ...[sign(SIGNS.up), "position:absolute", `font-size:${size}em`],
      `margin-inline-start:${far}em`,
    ),
    rule(`${me}[${SORTED}=down]${behind}`, sign(SIGNS.down)),
  ].join("");
}

// --- the tracks

/** How wide one of the columns is, as a track. */
type Track = (nth: number) => string;
/** What stands in `TRACKS`. A column in which nothing is at all has no room, and nothing before it. */
function tracksOf(
  isThere: readonly boolean[],
  hasRest: boolean,
  gap: number,
  trackOf: Track,
): string {
  let isAfter = false;
  const all = isThere.flatMap((is, nth) => {
    const between = nth === 0 ? [] : [is && isAfter ? px(gap) : "0px"];
    isAfter ||= is;
    return [...between, is ? trackOf(nth) : "0px"];
  });
  // Where nothing takes the rest, it's left free behind the last column.
  return [...all, hasRest ? "0px" : "minmax(0,1fr)"].join(" ");
}
/** The same in numbers, by what stands in these columns. */
export function measuredTracks(
  { most, least }: Measured,
  says: readonly Says[],
  gap: number,
): string {
  const isThere = most.map((size) => size >= 0);
  return tracksOf(isThere, hasRestIn(says, isThere), gap, (nth) => {
    const [said, from, to] = [says[nth], least[nth] ?? 0, most[nth] ?? 0];
    return typeof said === "number"
      ? px(said)
      : `minmax(${px(from)},${said === "rest" ? "1fr" : px(Math.max(from, to))})`;
  });
}
const hasRestIn = (says: readonly unknown[], isThere: readonly boolean[]): boolean =>
  isThere.some((is, nth) => is && says[nth] === "rest");
/** What a table says while its rows share one grid. Each number has a name, so that it can grow with the letters. */
export function sharedStyle(part: Part, table: Cell, { counts, isThere, clamped }: Filled): string {
  const [says, tellers] = [saysOf(part, table, counts), tellersIn(part, table, counts)];
  const { gap } = table.table ?? NO_ROWS;
  const tracks = tracksOf(isThere, hasRestIn(says, isThere), gap, (nth) => {
    const said = says[nth];
    const floor = clamped?.[nth];
    const least = floor === undefined ? "min-content" : px(floor);
    return typeof said === "number"
      ? `var(${wideOf(tellers[nth]?.id ?? 0)},${px(said)})`
      : `minmax(${least},${said === "rest" ? "1fr" : "max-content"})`;
  });
  return [`${TRACKS}:${tracks}`, ...countsStyle(counts)].join(";");
}
export const countsStyle = (counts: Measured["counts"]): readonly string[] =>
  [...counts].map(([list, count]) => `${countOf(list)}:${count}`);

// --- what is there

/** A row of a table: its box, and the part that it's in. */
export type Lined = readonly [part: Part, row: Cell];
/** All rows of a table that are there, also those in other boxes. */
export function* linedIn(part: Part, around: Cell, rowsAt: RowsAt): Generator<Lined> {
  const { cells } = part.list;
  for (let at = around.at + 1; at < around.end; at = cells[at]?.end ?? around.end) {
    const cell = cells[at] as Cell;
    if (part.isThere[at]) {
      yield* linedAt(part, cell, rowsAt);
    }
  }
}
/** The same for a box in it, and all that is in there. */
export function* linedAt(part: Part, cell: Cell, rowsAt: RowsAt): Generator<Lined> {
  const [first] = cell.rows?.cells ?? [];
  if (cell.lined) {
    yield [part, cell];
  } else if (cell.isBetween) {
    yield* linedIn(part, cell, rowsAt);
  } else if (first?.lined ?? first?.isBetween) {
    for (const row of rowsAt(part, cell)) {
      yield* linedAt(row, first as Cell, rowsAt);
    }
  }
}
/** The boxes of a row that each have a column, or several. */
export const kidsOf = ({ cells }: Cells, row: Cell): readonly Cell[] =>
  cells.slice(row.at + 1, row.end).filter(({ up, column }) => up === row.at && column);

/** How many columns each list has, and in which of all columns there is something. */
export interface Filled extends Pick<Measured, "counts"> {
  readonly isThere: readonly boolean[];
  /** Minimum track width (px) for columns where every cell is clamped, or `undefined` to use `min-content`. */
  readonly clamped?: readonly (number | undefined)[] | undefined;
}
const clampFloor = (
  row: Cell,
  cell: Cell,
  cells: readonly Cell[],
  low: boolean,
): number | undefined =>
  cell.clamp !== undefined && (!low || fitsClampIn(row, cell, cells))
    ? Math.max(cell.size[0], cell.look.wide, padsOf(cell, 0))
    : undefined;
const mergeFloor = (
  prev: number | undefined,
  next: number | undefined,
  seen: boolean,
): number | undefined =>
  next === undefined
    ? undefined
    : seen
      ? prev === undefined
        ? undefined
        : Math.max(prev, next)
      : next;

/** `known` says how many columns the lists have in the whole table. */
export function filledBy(
  rows: readonly Lined[],
  rowsAt: RowsAt,
  known?: Measured["counts"],
): Filled {
  const counts = known ?? countsIn(rows, rowsAt);
  const isThere: boolean[] = [];
  const clamped: (number | undefined)[] = [];
  for (const [part, row] of rows) {
    const low = isLow(row);
    for (const kid of kidsOf(part.list, row).filter(({ at }) => part.isThere[at])) {
      const start = startOf(kid, counts);
      if (isRowList(kid)) {
        for (const [offset, item] of rowsAt(part, kid).entries()) {
          const nth = start + offset;
          const root = item.list.cells[0];
          const floor = root ? clampFloor(row, root, item.list.cells, low) : undefined;
          clamped[nth] = mergeFloor(clamped[nth], floor, isThere[nth] === true);
          isThere[nth] = true;
        }
      } else {
        const own = spanOf(kid, counts);
        const floor = clampFloor(row, kid, part.list.cells, low);
        for (let nth = start; nth < start + own; nth++) {
          clamped[nth] = mergeFloor(clamped[nth], floor, isThere[nth] === true);
          isThere[nth] = true;
        }
      }
    }
  }
  return {
    counts,
    isThere: Array.from(isThere, (is) => is === true),
    clamped: Array.from(isThere, (is, nth) => (is === true ? clamped[nth] : undefined)),
  };
}
function countsIn(rows: readonly Lined[], rowsAt: RowsAt): Measured["counts"] {
  const counts = new Map<number, number>();
  for (const [part, row] of rows) {
    for (const kid of kidsOf(part.list, row).filter(
      (one) => isRowList(one) && part.isThere[one.at],
    )) {
      counts.set(kid.id, Math.max(counts.get(kid.id) ?? 0, rowsAt(part, kid).length));
    }
  }
  return counts;
}

/** Before which boxes of a column there is all the room that is left. */
export type SpacersOf = (list: Cells, around: Cell) => ReadonlySet<number>;
/**
 * Before any code runs, the rows of a table share one grid. What scrolls below its head then says that it takes all the room
 * that is left.
 */
export function sharedIn(
  part: Part,
  cell: Cell,
  spacersOf: SpacersOf,
  rowsAt: RowsAt,
): Readonly<Record<string, string | undefined>> {
  if (cell.isBetween && !isScroller(cell)) {
    return { style: heightsIn(part, cell, spacersOf, rowsAt) };
  }
  if (!cell.table) {
    return {};
  }
  const rows = [...linedIn(part, cell, rowsAt)];
  return rows.length === 0
    ? {}
    : { [SHARES]: "", style: sharedStyle(part, cell, filledBy(rows, rowsAt)) };
}
/**
 * How high the boxes in one of a table's are in such a grid. One of them can take the rest, or stand at the end of it, or give way
 * when there is too little.
 */
function heightsIn(
  part: Part,
  around: Cell,
  spacersOf: SpacersOf,
  rowsAt: RowsAt,
): string | undefined {
  const { list, isThere } = part;
  const spacers = spacersOf(list, around);
  const kids = list.cells
    .slice(around.at + 1, around.end)
    .filter((kid) => kid.up === around.at && isThere[kid.at] && !isLifted(kid));
  const hasRest = kids.some(({ box }) => box.rest);
  // What scrolls is as high as what is in it, so nothing in there has too little room.
  const isTight = !isScroller(around) || !scrollsDown(around);
  const tracks = kids.map((kid) => {
    const { at, box, shrinks } = kid;
    if (box.rest) {
      return "1fr";
    }
    const isList = isRowList(kid);
    const count = isList ? Math.max(1, rowsAt(part, kid).length) : 1;
    const own = count > 1 ? `repeat(${count},${WHOLE})` : WHOLE;
    const least = shrinks && isTight ? "auto" : own;
    return hasRest || isList || !spacers.has(at) ? least : `minmax(${least},1fr)`;
  });
  return tracks.every((track) => track.endsWith(WHOLE) || track.endsWith(`${WHOLE})`))
    ? undefined
    : `grid-template-rows:${tracks.join(" ")}`;
}
const WHOLE = "max-content";
/** The same for what stands one step further in: in the table itself, and in a box of it that scrolls. */
export const heightsInside = (
  part: Part,
  cell: Cell,
  ...how: [SpacersOf, RowsAt]
): string | undefined =>
  cell.table || (cell.isBetween && isScroller(cell)) ? heightsIn(part, cell, ...how) : undefined;

// --- the rules

/** All that a box has to say in a table, beside what every box does. */
export const rulesOf = (list: Cells, cell: Cell): string =>
  (cell.table ? tableRules(list, cell) : "") +
  (cell.lined ? sharedRules(list, cell) : "") +
  (canSort(cell) ? signRules(`.b${cell.id}`, cell) : "");

/** Between which lines of the shared grid a box stands. Both count from the outside in, and begin with 1. */
type Lines = readonly [from: number, to: number];

/** All that only the whole table knows. Its other rules are those of every box. */
function tableRules({ cells }: Cells, table: Cell): string {
  const all = [...standingIn(cells, table)];
  const { before, after, bars: most } = table.table ?? NO_ROWS;
  const lefts = edgesOf(before, ...all.map(({ left }) => left));
  const rights = edgesOf(after, ...all.map(({ right }) => right));
  // Where none of its rows scrolls, no column has to make room for a bar.
  // What only stands between them can scroll as well, and has its bar in itself.
  const scroller =
    most > 0 ? all.find(({ cell }) => cell.isBetween === true && hasBar(cell)) : undefined;
  const bar = scroller && barAt(all, scroller);
  const linesOf = ({ left, right, bars }: Stood): Lines => {
    const isInside = bar !== undefined && (bars > 0 || right > bar);
    return [lefts.indexOf(left) + 1, rights.indexOf(right) + (isInside ? 2 : 1)];
  };
  const found = new Map<Cell, Lines>([[table, OUTSIDE]]);
  const shares = `.b${table.id}[${SHARES}]`;
  const rules = all.map((one) => {
    const around = found.get(one.around) ?? OUTSIDE;
    const own = linesOf(one);
    // What scrolls below the head is as wide as all of the box around it.
    found.set(one.cell, one.cell.isBelow ? around : own);
    const place = `grid-column:${own[0] - around[0] + 1}/${around[1] - own[1] - 1}`;
    // Only one of them has a track. In such a box, others can scroll as well, but then nobody sees two bars side by side.
    const isAtBar = hasBar(one.cell) && one.bars === 0 && barAt(all, one) === bar;
    return placeRules(shares, one, place, isAtBar);
  });
  // From the last column to the edge of the table. The bar has a track as well, and that is as wide as it is.
  const behind = [...rights.entries()]
    .reverse()
    .flatMap(([k, right]) => [
      ...(right === bar ? ["max-content"] : []),
      ...(k > 0 ? [px(right - (rights[k - 1] ?? 0))] : []),
    ]);
  const steps = lefts.slice(1).map((left, k) => px(left - (lefts[k] ?? 0)));
  const inside = `.b${table.id}>.w>.in`;
  return [
    rule(inside, `min-width:max(100%,var(${LEAST},0px))`),
    // Around a table, whoever asks how narrow it can get hears that of its columns, and not this.
    rule(
      `.b${table.id}>.w::before`,
      ...['content:""', "display:grid", `grid-template-columns:minmax(0,var(${WANTS},0px))`],
    ),
    // By this, the longest word counts for how narrow a column can get, and not only a letter of it.
    rule(`.b${table.id} ${WORDS}`, "overflow-wrap:break-word"),
    // Nothing scrolls on paper, so there is no bar that anybody would have to leave room for.
    `@media print{${rule(`.b${table.id}`, `${BAR}:0px`)}}`,
    rule(
      `${shares}>.w>.in`,
      ...grid(table),
      `grid-template-columns:${[...steps, `var(${TRACKS})`, ...behind].join(" ")}`,
      "min-width:min-content",
    ),
    rule(shares, `${SHARE}:${ASKED}`),
    noSpacers(`${shares}>.w>.in`),
    ...rules,
  ].join("");
}
const WORDS = ":is(h1,h2,p,label,span,button,a)";
const OUTSIDE: Lines = [1, 1];
/** In a grid, each of these would be a row of its own. So the box behind it has all the room that is left, and stands at the end. */
const noSpacers = (around: string): string =>
  rule(`${around}>.s`, "display:none") +
  rule(`${around}>.s+*`, "align-self:end") +
  rule(`${around}>.s+:has(+.s)`, "align-self:center");
/** How far from the edge of the table a box scrolls, so that a bar stands there. */
function barAt(all: readonly Stood[], { cell, around, right }: Stood): number {
  return cell.isBelow ? (all.find((one) => one.cell === around)?.right ?? 0) : right;
}
const grid = ({ look }: Cell): readonly string[] => [
  // With "auto", a browser would only keep the least height of a button, and not all of its lines.
  ...["display:grid", "grid-auto-rows:max-content", "align-content:start"],
  `gap:${px(look.gap)} 0`,
];
/** How the boxes in a row of a table follow each other. It has as many tracks before its columns as all of them together. */
export function flowInRow({ look: { padY }, lined }: Cell): readonly string[] {
  const { steps = [], after = 0, bars = 0 } = lined ?? {};
  // Beside a row that doesn't scroll with the others, as much room is free as their bar takes.
  const bar = bars > 0 ? `calc(${bars}*var(${BAR},0px))` : "0";
  return [
    `display:grid;grid:minmax(0,1fr)/${[...steps.map(px), `var(${TRACKS},)`, px(after)].join(" ")}`,
    `padding:${px(padY)} ${bar} ${px(padY)} 0`,
    // The table says how wide it wants to be. So no browser has to add that up in every row.
    "contain:inline-size",
  ];
}
const SUBGRID = "grid-template-columns:subgrid";
function lowRowClamps(me: string, row: Cell, cells: readonly Cell[]): string {
  const selectors: string[] = [];
  const walk = (list: readonly Cell[], from: number, to: number): void => {
    for (let at = from; at < to; at++) {
      const kid = list[at];
      if (!kid) continue;
      if (kid.rows) {
        walk(kid.rows.cells, 0, kid.rows.cells.length);
      } else if (kid.clamp !== undefined && kid.clamp > 1 && fitsClampIn(row, kid, list)) {
        selectors.push(`${me} .b${kid.id}>.in`);
      }
    }
  };
  walk(cells, row.at + 1, row.end);
  return selectors.length === 0 ? "" : rule(selectors.join(","), "white-space:pre-wrap");
}
/**
 * One of its boxes while all rows share one grid. `place` says between which lines of the box around it. And with `isAtBar`, its
 * scroll bar stands in the track for that.
 */
function placeRules(
  shares: string,
  { cell, cells, of }: Stood,
  place: string,
  isAtBar: boolean,
): string {
  const me = `${shares} .b${cell.id}`;
  const list = of ? listRules(`${shares} .b${of.id}`, of) : "";
  const { padY } = cell.look;
  const { foot = 0 } = cell;
  if (cell.lined) {
    // A part of a back end has its words right in its box, and takes that from the row.
    const words = isLow(cell)
      ? rule(`${me},${me} ${WORDS}`, "white-space:pre") + lowRowClamps(me, cell, cells)
      : "";
    return list + rule(me, place, SUBGRID, "contain:none") + words;
  }
  if (!cell.isBetween) {
    return [
      ...[list, rule(me, place, `justify-self:${ACROSS[cell.sits[0]]}`, "align-self:auto")],
      // The longest word between the rows says nothing about how narrow a column can get.
      rule(`${me}${WORDS},${me} ${WORDS}`, "overflow-wrap:anywhere"),
    ].join("");
  }
  if (!isScroller(cell)) {
    const inside = isHollow(cell) ? `${me}>.in` : me;
    return [
      ...[list, rule(me, place, ...grid(cell), SUBGRID, `padding:${px(padY)} 0`)],
      // Its name stands as far from its edge as with a padding.
      cell.named === undefined ? "" : rule(`${me}::before`, "margin-left:8px"),
      ...[inside === me ? "" : rule(inside, "display:contents"), noSpacers(inside)],
    ].join("");
  }
  const view = `${me}>.${cell.box.scrolls ? "v" : "w"}`;
  return [
    list,
    cell.isBelow
      ? rule(me, "display:contents")
      : rule(me, place, "display:grid", SUBGRID, "padding:0"),
    rule(
      view,
      ...["grid-column:1/-1", ...grid(cell), SUBGRID, "min-height:0"],
      `padding:${px(padY)} 0 ${px(padY + foot)}`,
      ...(cell.isBelow ? [`margin:${px(-padY)} 0 ${px(-padY - foot)}`] : []),
      // Safari would lose the columns without a bar that is always there.
      "overflow:hidden scroll",
    ),
    ...(isAtBar ? [rule(`${view}::after`, 'content:""', "grid-area:1/-2/2/-1")] : []),
    rule(`${view}>.in`, "display:contents"),
    noSpacers(`${view}>.in`),
    // On paper, what scrolls is as high as all that is in it. Its rows still need the columns.
    `@media print{${rule(view, "display:grid!important")}}`,
  ].join("");
}
/** A long list has only its first rows, and room for all others. And one without any still stands between two others. */
const listRules = (me: string, { look, pitch }: Cell): string =>
  rule(`${me}:not(:empty),${me}>.r`, "display:contents") +
  (pitch === undefined
    ? ""
    : rule(
        `${me}[style]::after`,
        ...['content:""', "grid-column:1/-1", `margin-top:${px(-look.gap)}`],
        `height:var(${BELOW},0px)`,
      ));
export const ACROSS: Readonly<Record<Sits, string>> = {
  fill: "stretch",
  start: "start",
  middle: "center",
  end: "end",
};
