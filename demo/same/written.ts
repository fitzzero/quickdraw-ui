// A page with a table as a build writes it, before its code comes. All rows of the table share one grid there, and the browser itself
// finds out how wide the columns are. Then the code takes over, and nothing may move.
import type { Filled } from "#draw/fill";
import { isLow } from "#engine/columns";
import { layOut } from "#engine/layout";
import { type Cell, type Cells, isHanging, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { cellsOf } from "#twin/css";
import { write } from "#twin/write";
import { newRuler } from "#web/ruler";
import { Twin } from "#web/twin";
import { boxesOf, type Difference, type Place } from "./boxes";

export function resize(root: HTMLElement, wide: number, high: number): void {
  root.style.cssText = `width:${wide}px;height:${high}px`;
}
interface Shown {
  readonly tree: Parameters<typeof prepare>[0];
  readonly screen: string;
  /** Each row has to say the same whenever somebody asks. Two pages are made of them. */
  readonly values: unknown;
}
/** Where the browser has each box before the code comes, and where our layout has it after that. */
export function* written(
  root: HTMLElement,
  skin: Skin,
  { tree, screen, values }: Shown,
  [wide, high]: readonly [wide: number, high: number],
): Generator<Difference> {
  const page = prepare(tree, screen, skin);
  const cells = [...cellsOf(page)];
  const isInLow = cells.some(isLowRow) && cells.some(isNumbered);
  const hasTwoShrinking =
    cells.filter(([cell]) => cell.isBetween === true && cell.shrinks).length > 1;
  // A build only writes pages for letters of the usual size.
  if ((skin.larger ?? 1) > 1 || isInLow || hasTwoShrinking || cells.some(isOdd)) {
    return;
  }
  // The page before it has said how wide a scroll bar is, and nobody has done that yet when a new one comes.
  resize(root, wide, high);
  root.classList.toggle("bare", cells.some(isGroup));
  root.innerHTML = write({ drawing: tree, screen, values } as Filled, skin).body;
  const from = root.getBoundingClientRect();
  const before = new Map(
    [...root.querySelectorAll("*")].map((one) => [one, one.getBoundingClientRect()]),
  );
  const twin = new Twin(root, page, values);
  layOut(twin.part, newRuler(twin), { wide, high });
  for (const one of boxesOf(twin, twin.part)) {
    const rect = one.element && before.get(one.element);
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      // What only stands between a table and its rows has no place of its own before that.
      continue;
    }
    const { left, top, width, height } = rect;
    const browser: Place = [left - from.left, top - from.top, width, height];
    const by = Math.max(...browser.map((size, k) => Math.abs(size - (one.ours[k] ?? 0))));
    yield { ...one, box: `${one.box}, before its code`, by, browser };
  }
  root.classList.remove("bare");
}
type Around = readonly [Cell, around: Cell | undefined, list: Cells];
/**
 * Some pages with a table look a bit different before their code comes. One that opens at its end still shows its beginning, and a
 * box in the middle of what is left stands at its end. Several boxes in one column get no narrower than their longest word. And
 * where nothing says how wide the table is, Firefox adds up more than the others.
 */
const isOdd = ([cell, around]: Around): boolean =>
  (cell.isBetween === true && isHanging(cell)) ||
  (isAmongRows(around) && cell.sits[1] === "middle") ||
  cell.column?.isShared === true ||
  (IS_FIREFOX && cell.table !== undefined && isByItself(cell, around));
/**
 * Words that have no room at all go on below only once the code is there. That's so in a row for one line, when somebody has drawn
 * how wide a column is, or something in it.
 */
const isLowRow = ([cell]: Around): boolean => cell.lined !== undefined && isLow(cell);
const isNumbered = ([cell, , list]: Around): boolean =>
  isInRow(list, cell) && (cell.rows?.cells[0]?.size ?? cell.size)[0] >= 0;
function isInRow(list: Cells, { up }: Cell): boolean {
  const around = list.cells[up];
  return around !== undefined && (around.lined !== undefined || isInRow(list, around));
}
const isAmongRows = (around: Cell | undefined): boolean =>
  (around?.table ?? around?.isBetween) !== undefined;
const isByItself = ({ box, sits }: Cell, around: Cell | undefined): boolean =>
  around?.along === 0 && box.over === undefined ? box.rest !== true : sits[0] !== "fill";
const IS_FIREFOX = CSS.supports("-moz-appearance", "none");
/** When some rows stand in a box beside those that scroll, only the player knows how much room the bar takes there. */
const isGroup = ([{ isBetween, isBelow }]: Around): boolean =>
  isBetween === true && isBelow !== true;
/** So here, nothing has a bar, whatever it says about its own. */
export const BARE = ".bare *{scrollbar-width:none!important}";
