// A page that a build writes is there before its code, and nobody can ask then how large somebody has set their letters. So
// its sheet says all that follows from them once more, counted in letters. `larger` (src/skin/skin.ts) does the same sum for
// the page that runs, and so hardly anything moves when that takes over. Only rows go on in new lines then.
import type { Way } from "#bones/place";
import { isSearchChoice } from "#bones/tree";
import { widthBy } from "#engine/columns";
import {
  type Cell,
  type Cells,
  isChoice,
  isHollow,
  isRolling,
  isRowList,
  type Page,
} from "#engine/page";
import { givenSize, gridOf } from "#engine/wraps";
import { cellsOf, insideOf } from "#twin/css";
import { mostAcross, sizeRule, wideOf } from "#twin/room";

/** What a look means by a pixel is a sixteenth of this. */
const USUAL = 16;
/** So many pixels, counted in letters of this size. */
const em = (size: number, own = USUAL): string => `${Math.round((size / own) * 1e5) / 1e5}em`;
/**
 * The same in whole pixels, as `larger` rounds: a half goes up. No computer can write a number such as 1.4 exactly, so that
 * is a hair more here. What isn't a whole one in the look stays as it is.
 */
function whole(size: number, own = USUAL): string {
  const isExact = Number.isInteger((size / own) * 16);
  const count = isExact ? em(size, own) : `${Math.ceil((size / own) * 1e5 + 0.5) / 1e5}em`;
  return Number.isInteger(size) ? `round(${count},1px)` : em(size, own);
}

/** `large` is the same page with larger letters: it knows what grows with them. */
export function inLetters(page: Page, large: Page): string {
  const rules = new Map<string, string[]>();
  const add = (where: string, says: string): void => {
    rules.set(says, [...(rules.get(says) ?? []), where]);
  };
  const others = [...cellsOf(large)];
  for (const [k, entry] of [...cellsOf(page)].entries()) {
    cellLetterRules(add, entry, others[k] ?? [entry[0], undefined, page]);
  }
  const all = [...rules].map(([says, where]) => `${where.join(",")}{${says}}`);
  const hasChipRound = [...rules.keys()].some((says) => says.includes("--qd-cr"));
  return [
    ...(hasChipRound
      ? ['@property --qd-cr{syntax:"<length>";inherits:true;initial-value:0px}']
      : []),
    // Older browsers can't round, and show the page as it's drawn until its code comes.
    "@supports (line-height:round(1em,1px)){",
    // Neither the size nor the font of the page around it count: where all letters have the same width, they'd be smaller.
    ".qd>*{font:medium sans-serif}",
    // A browser has sizes of its own for titles. Where the words stand one step further in, theirs would count from there.
    ":where(.qd :is(h1,h2,h3,h4,h5,h6)){font-size:1em}",
    ...all,
    "}",
    // An iPhone has its own setting for all apps, and only says it in this font (src/web/letter-size.ts).
    "@supports (-webkit-touch-callout:none){.qd{font:-apple-system-body}.qd>*{font-size:max(16px,16em/17)}}",
  ].join("\n");
}
type CellEntry = readonly [Cell, Cell | undefined, Cells];
function cellLetterRules(
  add: (where: string, says: string) => void,
  [cell, , list]: CellEntry,
  [big, around, bigList]: CellEntry,
): void {
  const me = `.b${cell.id}`;
  if (hasLetters(cell)) {
    add(insideOf(me, cell), fontIn(cell));
    if (isChoice(cell) || cell.picks) {
      add(`${me}>.${cell.picks ? "p" : "e"}`, fontIn(cell));
    }
    if (isChoice(cell) && isSearchChoice(cell.box) && cell.box.several) {
      severalChoiceRules(add, me, cell, big);
    }
  }
  for (const says of isRolling(cell) ? linesIn(cell, big) : []) {
    add(insideOf(me, cell), says);
  }
  const isFree = canWidenInRow(big, around, bigList.cells);
  const inGrid = Boolean(around && gridOf(around, cell.up >= 0 ? list : undefined));
  for (const says of [
    ...(isFree ? wideIn(cell, big, inGrid) : []),
    ...highIn(cell, big),
    ...columnsIn(cell, big),
    ...gridTrackIn(cell, big, list, bigList),
  ]) {
    add(me, says);
  }
}
/**
 * A row can't go on in a new line before its code comes, unless the drawing says that it wraps.
 * Otherwise a box only gets wider there when another one gives way. In a table it does, with all of its column.
 */
function canWidenInRow(big: Cell, around: Cell | undefined, cells: readonly Cell[]): boolean {
  const isInRow = around?.along === 0 && !around.lined && big.box.over === undefined;
  return (
    !isInRow || around?.box.wraps === true || cells.some(({ up, box }) => up === big.up && box.rest)
  );
}
const hasLetters = ({ holds, rows }: Cell): boolean => !holds && !rows;
function severalChoiceRules(
  add: (where: string, says: string) => void,
  me: string,
  cell: Cell,
  big: Cell,
): void {
  add(`${me} .cx`, `font-size:${whole(8, 10)}`);
  add(`${me} .ci`, "height:calc(1lh + 6px)");
  const padOf = ({ padY, high, words }: Cell["look"]): number =>
    Math.max(padY, Math.max(4, Math.floor((high - (words.line + 6)) / 2)));
  if (padOf(cell.look) !== padOf(big.look)) {
    add(
      `${me}>span.in`,
      `padding-block:max(${Math.max(cell.look.padY, 4)}px,round(down,(${cell.look.high - 6}px - 1lh)/2,1px))`,
    );
  }
  const roundOf = ({ round, words }: Cell["look"]): number =>
    Math.max(4, Math.min(round, Math.round((words.line + 6) / 2)));
  if (roundOf(cell.look) !== roundOf(big.look)) {
    const radius = `clamp(4px,round((1lh + 6px)/2,1px),${cell.look.round}px)`;
    add(`${me} span.c`, `--qd-cr:${radius};border-radius:var(--qd-cr)`);
    add(`${me} .cx`, "border-radius:max(3px,var(--qd-cr) - 2px)");
  }
}
function fontIn({ look: { words } }: Cell): string {
  const { size, line, track = 0 } = words;
  const space = track === 0 ? "" : `;letter-spacing:${em(track, size)}`;
  return `font-size:${em(size)};line-height:${whole(line, size)}${space}`;
}
const ownLetters = (cell: Cell): number =>
  hasLetters(cell) && !isHollow(cell) ? cell.look.words.size : USUAL;
/** A size that is another one with larger letters. It never gets smaller than it's drawn. */
function sizeIn(cell: Cell, way: Way, other: number): readonly string[] {
  const drawn = cell.size[way];
  // Where the words stand one step further in, the box around them has the letters of the page.
  const own = ownLetters(cell);
  return drawn < 0 || drawn === other ? [] : [sizeRule(cell, way, largest(drawn, own))];
}
const largest = (drawn: number, own = USUAL): string => `max(${drawn}px,${whole(drawn, own)})`;
/** The columns of a table that have a width in the drawing. All of its rows share one grid, so the table itself says it. */
function columnsIn({ table }: Cell, { table: big }: Cell): readonly string[] {
  const widthsOf = (one: Cell["table"]): readonly (readonly [Cell, number])[] =>
    (one?.rows ?? []).flatMap(({ cells }) => cells.map((cell) => [cell, widthBy(cell)] as const));
  const others = widthsOf(big);
  return widthsOf(table).flatMap(([cell, drawn], k) =>
    drawn < 0 || drawn === others[k]?.[1] ? [] : [`${wideOf(cell.id)}:${largest(drawn)}`],
  );
}
function gridTrackIn(cell: Cell, big: Cell, list: Cells, bigList: Cells): readonly string[] {
  const [grid, bigGrid] = [gridOf(cell, list), gridOf(big, bigList)];
  if (!grid || !bigGrid) {
    return [];
  }
  const [drawn, other] = [grid.teller.size[0], bigGrid.teller.size[0]];
  return drawn < 0 || drawn === other ? [] : [`${wideOf(grid.teller.id)}:${largest(grid.wide)}`];
}
const wideIn = (cell: Cell, big: Cell, inGrid: boolean): readonly string[] => {
  if (cell.box.rest) {
    const [own, other] = isRowList(cell)
      ? [cell.wraps && !gridOf(cell) ? cell.rows?.cells[0] : undefined, big.rows?.cells[0]]
      : [cell, big];
    if (inGrid || !own || !other || own.size[0] < 0 || own.size[0] === other.size[0]) {
      return [];
    }
    return [`${wideOf(own.id)}:${largest(givenSize(own, 0), ownLetters(cell))}`];
  }
  return [
    ...sizeIn(cell, 0, big.size[0]),
    ...(big.over && cell.size[0] >= 0 ? [`max-width:${mostAcross(big, 0)}`] : []),
  ];
};
/** A menu at its button has a rule of its own. */
function highIn(cell: Cell, big: Cell): readonly string[] {
  const { stands, box, look } = cell;
  const { lines, high, rest } = box;
  if (stands) {
    return [];
  }
  if (typeof lines !== "number" || !isRolling(cell) || high !== undefined || rest) {
    return sizeIn(cell, 1, big.tall ?? big.size[1]);
  }
  // A field that is always so many lines high.
  const line = whole(look.words.line);
  return [sizeRule(cell, 1, `calc(${lines}*${line} + 2*${aboveLines(cell, big, line)})`)];
}
/**
 * The room above the lines of such a field, where each of them is so high. It's as much as above the only line of another field
 * (`forLong` in src/engine/lines.ts). So larger letters leave less of it, down to what the look says.
 */
const aboveLines = ({ look: { high } }: Cell, big: Cell, line: string): string =>
  `max(${big.look.padY}px,(${high}px - ${line})/2)`;
function linesIn(cell: Cell, big: Cell): readonly string[] {
  const { upTo } = cell;
  const room = aboveLines(cell, big, "1lh");
  return [
    ...(cell.look.padY === big.look.padY ? [] : [`padding-block:${room}`]),
    ...(upTo === undefined ? [] : [`max-height:calc(${upTo}lh + 2*${room})`]),
  ];
}
