// A page that a build writes is there before its code, and nobody can ask then how large somebody has set their letters. So
// its sheet says all that follows from them once more, counted in letters. `larger` (src/skin/skin.ts) does the same sum for
// the page that runs, and so hardly anything moves when that takes over. Only rows go on in new lines then.
import type { Way } from "#bones/place";
import { widthBy } from "#engine/columns";
import { type Cell, isChoice, isHollow, isRolling, type Page } from "#engine/page";
import { cellsOf, insideOf } from "#twin/css";
import { mostAcross, sizeRule } from "#twin/room";
import { wideOf } from "#twin/table";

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
  for (const [k, [cell]] of [...cellsOf(page)].entries()) {
    const me = `.b${cell.id}`;
    if (hasLetters(cell)) {
      add(insideOf(me, cell), fontIn(cell));
      if (isChoice(cell) || cell.picks) {
        add(`${me}>.${cell.picks ? "p" : "e"}`, fontIn(cell));
      }
    }
    const [big, around, { cells }] = others[k] ?? [cell, undefined, page];
    for (const says of isRolling(cell) ? linesIn(cell, big) : []) {
      add(insideOf(me, cell), says);
    }
    // A row can't go on in a new line before its code comes. So a box only gets wider there when another one gives way.
    // In a table it does, with all of its column.
    const isInRow = around?.along === 0 && !around.lined && big.box.over === undefined;
    const isFree = !isInRow || cells.some(({ up, box }) => up === big.up && box.rest);
    const columns = columnsIn(cell, big);
    for (const says of [...(isFree ? wideIn(cell, big) : []), ...highIn(cell, big), ...columns]) {
      add(me, says);
    }
  }
  const all = [...rules].map(([says, where]) => `${where.join(",")}{${says}}`);
  return [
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
const hasLetters = ({ holds, rows }: Cell): boolean => !holds && !rows;
function fontIn({ look: { words } }: Cell): string {
  const { size, line, track = 0 } = words;
  const space = track === 0 ? "" : `;letter-spacing:${em(track, size)}`;
  return `font-size:${em(size)};line-height:${whole(line, size)}${space}`;
}
/** A size that is another one with larger letters. It never gets smaller than it's drawn. */
function sizeIn(cell: Cell, way: Way, other: number): readonly string[] {
  const drawn = cell.size[way];
  // Where the words stand one step further in, the box around them has the letters of the page.
  const own = hasLetters(cell) && !isHollow(cell) ? cell.look.words.size : USUAL;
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
const wideIn = (cell: Cell, big: Cell): readonly string[] => [
  ...sizeIn(cell, 0, big.size[0]),
  ...(big.over && cell.size[0] >= 0 ? [`max-width:${mostAcross(big, 0)}`] : []),
];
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
