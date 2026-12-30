// The browser's half of a table: how wide its columns are while the page runs. It comes along with the word `table`, because
// package.json puts this file in the place of `#table-kit`. So a page with one has all of it from the beginning, and an app without
// any loads nothing of it.
import { bringTables } from "#engine/table-kit";
import { TABLES } from "#twin/table-kit";
import { Tables } from "#web/tables";

/** For the word itself, and for whoever shows a drawing that has come as a text. */
export const bringThem = (): void => bringTables({ ...TABLES, player: Tables });
