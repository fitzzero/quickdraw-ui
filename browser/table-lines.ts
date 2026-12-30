// Where the columns of a table stand, row by row, for whoever tests whether they line up.
import type { Locator, Page } from "playwright/test";

type Hatch = Window & { lines: (table: Element) => Lines };
export interface Lines {
  /** Where each column begins in the head, and how wide it is, to a hundredth of a pixel. */
  readonly head: readonly (readonly [left: number, wide: number])[];
  /** So many rows are there, and so far is the one furthest off that. */
  readonly rows: number;
  readonly off: number;
}
/** All rows of a table at the same moment. It stands in the page, so that one can also ask for it with each picture. */
export function lines(all: Element): Lines {
  /** A cell around a button is no box of its own. */
  const boxOf = (cell: Element): Element | undefined =>
    getComputedStyle(cell).display === "contents"
      ? [...cell.children].find((one) => one.checkVisibility())
      : cell;
  const cellsOf = (one: Element): readonly (readonly [number, number])[] =>
    [...one.querySelectorAll("[role=cell],[role=columnheader]")].map((cell) => {
      const { left = 0, width = 0 } = boxOf(cell)?.getBoundingClientRect() ?? {};
      return [Math.round(left * 100) / 100, Math.round(width * 100) / 100] as const;
    });
  const [first, ...others] = [...all.querySelectorAll("[role=row]")].map(cellsOf);
  const far = others.map((cells) =>
    Math.max(0, ...cells.map(([left], k) => Math.abs(left - (first?.[k]?.[0] ?? left)))),
  );
  return { head: first ?? [], rows: others.length, off: Math.max(0, ...far) };
}
/** What scrolls a table to the side stands right around it. */
export const sideOf = (table: Locator): Locator => table.locator("xpath=..");
export const linesOf = (table: Locator): Promise<Lines> =>
  table.evaluate((all) => (window as unknown as Hatch).lines(all));
/** Before a page opens. */
export const bringLines = (page: Page): Promise<unknown> =>
  page.addInitScript(`window.lines = ${lines.toString()}`);
/** Both the browser and the engine round a column to a part of a pixel that nobody sees. */
export const NOTHING = 0.1;
