// What is wrong with a table on a page that runs: our own layout and the browser don't agree, or its rows don't line up.
import type { Part } from "#engine/given";
import { layOut, layOutRow } from "#engine/layout";
import type { Cell } from "#engine/page";
import { linedIn } from "#twin/table";
import { newRuler } from "#web/ruler";
import type { Twin } from "#web/twin";
import { boxesOf } from "../same/boxes";

/** Where our own layout has something else than the browser. */
export function* wrongIn(
  twin: Twin,
  [wide, high]: readonly [wide: number, high: number],
): Generator<string> {
  const { part, root } = twin;
  const ruler = newRuler(twin);
  layOut(part, ruler, { wide, high });
  // The rows of a long list wait until somebody sees them. Until then, they don't say how wide a column is either.
  const unseen: Element[] = [];
  for (const { at } of part.list.cells.filter((cell) => cell.rows && part.isThere[cell.at])) {
    const list = twin.listAt(part, at);
    for (const row of list?.isLong ? twin.rowsAt(part, at) : []) {
      layOutRow(row, ruler, part, at);
      if (!list?.seen.includes(row)) {
        unseen.push(twin.elementAt(row, 0));
      }
    }
  }
  // Our layout has all of it as if nobody had scrolled there.
  const scrolled = [...root.querySelectorAll(".v,.w")];
  for (const { box, element, by, browser, ours } of boxesOf(twin, part, 0, 0, scrolled)) {
    // Firefox counts in 60ths of a pixel, and a table can have hundreds of columns.
    if (by > 0.5 + browser[0] / 50_000 && !unseen.some((row) => element && row.contains(element))) {
      const [there, here] = [browser, ours].map((all) =>
        all.map((one) => one.toFixed(1)).join(" "),
      );
      yield `${box} is at ${there}, and for us at ${here}`;
    }
  }
}
/** Where a row has a column elsewhere than the first one of its table. */
export function* crookedIn(twin: Twin): Generator<string> {
  const { list, isThere } = twin.part;
  const rowsAt = (part: Part, { at }: Cell): readonly Part[] => twin.rowsAt(part, at);
  for (const table of list.cells.filter(({ table: is, at }) => is && isThere[at])) {
    let first: readonly number[] | undefined;
    for (const [part, { at, lined }] of linedIn(twin.part, table, rowsAt)) {
      const element = twin.elementAt(part, at);
      const tracks = getComputedStyle(element)
        .gridTemplateColumns.split(" ")
        .map(Number.parseFloat);
      // Where its first column begins, and where each one ends. Before that, a row can stand further in than others.
      let x = element.getBoundingClientRect().left;
      const all = [x, ...tracks.map((wide) => (x += wide))];
      const edges = all.slice(lined?.steps.length ?? 0);
      first ??= edges;
      // Behind the last column, each group of rows has its own room.
      const nth = first.findIndex(
        (edge, k) => edges[k] !== undefined && Math.abs(edge - (edges[k] ?? 0)) > 0.3,
      );
      if (nth !== -1 && nth < Math.min(first.length, edges.length) - 1) {
        yield `edge ${nth} of its columns is at ${edges[nth]?.toFixed(1)}, and in the first row at ${first[nth]?.toFixed(1)}`;
      }
    }
  }
}
