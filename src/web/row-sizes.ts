// How wide the things in the rows of a table want to be, asked from the browser.
import { type Measured, startOf } from "#engine/columns";
import type { Part } from "#engine/given";
import { padsOf } from "#engine/laying";
import { type Cell, showsWords } from "#engine/page";
import { fontOf } from "#twin/css";
import { ASKED, kidsOf, type Lined, SHARE } from "#twin/table";
import { isFlat } from "#web/angles";
import type { Twin } from "#web/twin";
import { homeOf, writeWords } from "#web/words";

/** By the columns of a row. Below zero, nothing is there. */
export type Sizes = readonly number[];
export interface Asked {
  readonly row: Lined;
  readonly isThere: readonly boolean[];
}

/**
 * How wide all of that is with as much room as it wants, or nothing for a row that nobody shows. Most rows only have words in one
 * line, and those are as wide as that already. So a list that somebody scrolls costs no more by it. All others get columns
 * without an end for a moment.
 */
export function widthsOf(
  twin: Twin,
  rows: readonly Asked[],
  counts: Measured["counts"],
): readonly (Sizes | undefined)[] {
  const canSee = isFlat(twin);
  const found = rows.map((row) => (canSee ? inPlace(twin, row, counts) : undefined));
  const others = sizesOf(
    twin,
    rows.filter((_, k) => !found[k]),
    "max-content",
  );
  let nth = 0;
  return found.map((sizes) => sizes ?? others[nth++]);
}
function inPlace(
  twin: Twin,
  { row: [part, row], isThere }: Asked,
  counts: Measured["counts"],
): Sizes | undefined {
  const sizes = isThere.map(() => -1);
  for (const cell of kidsOf(part.list, row)) {
    if (part.isThere[cell.at]) {
      const wide = wideIn(twin, part, cell);
      if (wide === undefined) {
        return undefined;
      }
      sizes[startOf(cell, counts)] = up(wide);
    }
  }
  return sizes;
}
function wideIn(twin: Twin, part: Part, cell: Cell): number | undefined {
  const { at, column, look, size } = cell;
  if (!showsWords(cell) || column?.isShared || size[0] >= 0 || cell.clamp !== undefined) {
    return undefined;
  }
  const words = part.words[at] === "" ? 0 : wordsIn(twin.elementAt(part, at));
  return words === undefined ? undefined : Math.max(look.wide, words / twin.zoom + padsOf(cell, 0));
}
let range: Range | undefined;
/** Only when they stand in one line, and are nothing but one text: none of them stands out, and nobody else has written into them. */
function wordsIn(element: Element): number | undefined {
  const node = homeOf(element).firstChild;
  if (!(node instanceof Text) || node.nextSibling) {
    return undefined;
  }
  range ??= document.createRange();
  range.selectNodeContents(node);
  const [line, another] = range.getClientRects();
  return another ? undefined : line?.width;
}

function containClamped(
  twin: Twin,
  part: Part,
  from: number,
  to: number,
  saved: [HTMLElement, string][],
): void {
  for (let at = from; at < to; at++) {
    const cell = part.list.cells[at];
    if (!cell || !part.isThere[at]) continue;
    if (cell.rows) {
      for (const item of twin.rowsAt(part, at)) {
        containClamped(twin, item, 0, item.list.cells.length, saved);
      }
    } else if (cell.clamp !== undefined) {
      const home = homeOf(twin.elementAt(part, at)) as HTMLElement;
      saved.push([home, home.style.contain]);
      home.style.contain = "inline-size";
    }
  }
}

/** How wide the things in these rows want to be, or how narrow they can get. First all of it is written, and then asked. */
export function sizesOf(
  twin: Twin,
  rows: readonly Asked[],
  want: "max-content" | "min-content",
): readonly (Sizes | undefined)[] {
  const clamped: [HTMLElement, string][] = [];
  if (want === "min-content") {
    for (const {
      row: [part, row],
    } of rows) {
      containClamped(twin, part, row.at + 1, row.end, clamped);
    }
  }
  const asked = rows.map(({ row: [part, { at, lined }], isThere }) => {
    const element = twin.elementAt(part, at);
    const before = lined?.steps.length ?? 0;
    const columns = isThere.map(() => want).join(" 0px ");
    element.style.gridTemplateColumns = `${"0px ".repeat(before)}${columns}`;
    element.style.setProperty(SHARE, ASKED);
    return { element, isThere, before };
  });
  const sizes = asked.map(({ element, isThere, before }) => {
    const tracks = getComputedStyle(element).gridTemplateColumns.split(" ").map(Number.parseFloat);
    const own = isThere.map((is, nth) => (is ? up(tracks[before + nth * 2] ?? Number.NaN) : -1));
    return own.some(Number.isNaN) ? undefined : own;
  });
  for (const { element } of asked) {
    element.style.gridTemplateColumns = "";
    element.style.removeProperty(SHARE);
  }
  for (const [home, before] of clamped) {
    home.style.contain = before;
  }
  return sizes;
}
/** A browser says a size with a few digits, and counts in 64ths of a pixel. With a bit less than that, a word has no room. */
const up = (size: number): number => Math.ceil(size * 64 - 0.05) / 64;
/** The widest of all these, column by column. */
export function widest(all: readonly Sizes[]): number[] {
  const sizes: number[] = [];
  for (const one of all) {
    for (const [nth, size] of one.entries()) {
      sizes[nth] = Math.max(sizes[nth] ?? -1, size);
    }
  }
  return sizes;
}
/** How wide the longest word of a box is. The words stand in an element of their own for that, so nothing on the page moves meanwhile. */
export function longestWord(twin: Twin, part: Part, at: number): number {
  const [around, probe] = [document.createElement("div"), document.createElement("span")];
  const { id, look } = part.list.cells[at] as Cell;
  // By this class, one knows what those look like that stand out. All else that it says is about a box, and this one is none.
  around.className = `b${id}`;
  around.style.display = "contents";
  probe.style.cssText = `position:absolute;visibility:hidden;width:min-content;white-space:pre-wrap;overflow-wrap:break-word;${fontOf(look.words)}`;
  writeWords(probe, part.words[at], part.marks[at]);
  around.append(probe);
  twin.root.append(around);
  const { width } = probe.getBoundingClientRect();
  around.remove();
  return width / twin.zoom;
}
