// Where the columns of a table stand, row by row, for whoever tests whether they line up.
import type { Locator, Page } from "playwright/test";

type Setter = (change: () => object) => void;
/** A page of the demo hands out its `set` itself, and one of our test apps in `app`. */
type Hatch = Window & {
  lines: (table: Element) => Lines;
  set?: Setter;
  app?: { readonly set: Setter };
};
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
/**
 * Does something, and looks at every picture from then on, until a few have come that are the same. It says how far a column stood
 * from where it belongs in the worst of them: in a row from its head, and in the head from both its old place and its new one.
 */
export const offMeanwhile = (table: Locator, change: object): Promise<number> =>
  table.evaluate(async (all, to) => {
    const { app, set = app?.set, lines: now } = window as unknown as Hatch;
    const seen = [now(all)];
    set?.(() => to);
    for (let still = 0; still < 5; ) {
      await new Promise((then) => {
        requestAnimationFrame(then);
      });
      const [next, last] = [now(all), seen.at(-1)];
      still = next.head.join() === last?.head.join() ? still + 1 : 0;
      seen.push(next);
    }
    const farFrom = (head: Lines["head"], other: Lines["head"] = []): number =>
      head.length === other.length
        ? Math.max(0, ...head.map(([left], k) => Math.abs(left - (other[k]?.[0] ?? left))))
        : Number.POSITIVE_INFINITY;
    const [first, last] = [seen[0], seen.at(-1)];
    return Math.max(
      ...seen.map(({ head, off }) =>
        Math.max(off, Math.min(farFrom(head, first?.head), farFrom(head, last?.head))),
      ),
    );
  }, change);
/** Before a page opens. */
export const bringLines = (page: Page): Promise<unknown> =>
  page.addInitScript(`window.lines = ${lines.toString()}`);
/** Both the browser and the engine round a column to a part of a pixel that nobody sees. */
export const NOTHING = 0.1;
