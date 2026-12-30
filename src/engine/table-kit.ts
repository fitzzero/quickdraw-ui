// What only a page with a table needs: which of its boxes stand in rows and columns, what a browser hears of that, and how wide
// they are while the page runs. The word `table` brings all of it along, as a sketch does with its own (`#kit`). So an app without
// that word loads nothing of it, and whoever asks here gets nothing.
//
// A drawing that comes as a text has no such word. So whoever shows one brings along what they need: a board, whoever tries a page,
// and a build that writes one.
import type * as boxes from "#engine/table";
import type * as roles from "#twin/roles";
import type * as sheet from "#twin/table";

export type { Column, Lined, Table } from "#engine/table";
export interface TableKit {
  /** Which boxes are its rows, and in which column each of theirs stands. */
  readonly boxes: typeof boxes;
  /** The rules for them in a style sheet. */
  readonly sheet: typeof sheet;
  /** What their elements say. */
  readonly roles: typeof roles;
  /** What a player does while the page runs, and only that player knows what it is: in a browser, it's `Tables`. */
  readonly player: unknown;
}
let brought: Partial<TableKit> = {};
export function bringTables(kit: Partial<TableKit>): void {
  brought = { ...brought, ...kit };
}
export const tableKit = (): Partial<TableKit> => brought;
