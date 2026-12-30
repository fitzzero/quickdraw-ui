// Every box of a page with both of its places: where the browser has it, and where we do.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Twin } from "#web/twin";

export type Place = readonly [left: number, top: number, wide: number, high: number];
export interface Difference {
  readonly box: string;
  readonly element?: Element;
  /** How far apart the two are, in pixels. */
  readonly by: number;
  readonly browser: Place;
  readonly ours: Place;
}
/**
 * Safari scrolls by whole pixels. When the sizes aren't whole ones, a list that opens at its end can stop one before that,
 * and nobody gets any further. Then all in it stands a pixel off, although both have laid it out the same way.
 */
const stoppedIn = ({ root }: Twin): readonly Element[] =>
  [...root.querySelectorAll(".v")].filter((view) => view.scrollLeft + view.scrollTop === -1);
/** So far off that is for an element, across and down. */
const offBy = (element: Element, stopped: readonly Element[]): readonly [number, number] =>
  stopped
    .filter((view) => view.contains(element))
    .reduce(([x, y], view) => [x + view.scrollLeft, y + view.scrollTop], [0, 0]);
/** Every box that's there, with both of its places. */
export function* boxesOf(
  twin: Twin,
  part: Part,
  left = 0,
  top = 0,
  stopped = stoppedIn(twin),
): Generator<Difference> {
  const from = twin.root.getBoundingClientRect();
  for (const cell of part.list.cells) {
    if (!part.isThere[cell.at]) {
      continue;
    }
    const [x, y, wide, high] = placeOf(part, cell);
    if (cell.rows) {
      for (const row of twin.rowsAt(part, cell.at)) {
        yield* boxesOf(twin, row, left + x + row.left, top + y + row.top, stopped);
      }
      continue;
    }
    const element = twin.elementAt(part, cell.at);
    const rect = element.getBoundingClientRect();
    const [across, down] = offBy(element, stopped);
    const [atX, atY] = [rect.left - from.left + across, rect.top - from.top + down];
    const ours: Place = [left + x, top + y, wide, high];
    const browser: Place = [atX, atY, rect.width, rect.height];
    const by = Math.max(...browser.map((size, k) => Math.abs(size - (ours[k] ?? 0))));
    yield { box: cell.box.name, element, by, browser, ours };
  }
}
export const placeOf = ({ x, y, w, h }: Part, { at }: Cell): Place => [
  x[at] ?? 0,
  y[at] ?? 0,
  w[at] ?? 0,
  h[at] ?? 0,
];
