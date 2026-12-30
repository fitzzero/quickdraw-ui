// What the elements of a table say while the page runs, as far as that can change: how many rows it has, which one each of them is, and
// by which column they're sorted.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import { indexOf, isInCell, sortOf, tableSays } from "#twin/roles";
import { setAll } from "#web/rows";
import type { Twin } from "#web/twin";

/** A long table says how many rows it has, and which of them each one is that is there. */
export function sayRows(twin: Twin, part: Part, at: number): void {
  const { cells } = part.list;
  const table = cells[at] as Cell;
  setAll(twin.scrollerAt(part, at).firstElementChild as Element, tableSays(part, table));
  for (const { at: nth } of table.table?.rows ?? []) {
    const cell = cells[nth] as Cell;
    const index = indexOf(part, cell);
    for (const row of cell.rows ? twin.rowsAt(part, nth) : [part]) {
      const number = index === undefined ? undefined : index + (cell.rows ? row.number : 0);
      setAll(twin.elementAt(row, cell.rows ? 0 : nth), { "aria-rowindex": number?.toString() });
    }
  }
}
/** Which way the rows are sorted by a column, the cell around its head says, unless that is one itself. */
export function saySorted(part: Part, cell: Cell, { parentElement: outside }: Element): void {
  if (outside && isInCell(cell)) {
    setAll(outside, sortOf(part, cell));
  }
}
