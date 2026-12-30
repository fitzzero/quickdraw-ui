// What the word `table` brings along, for whatever shows the page. It takes this from `#table-kit`, and package.json says which file that
// is: for the compiler it's this one, because it knows no player. And wherever it runs, it's the one of a player, with all of this and
// that player's own half. Today that's the browser's, `src/web/table-kit.ts`.
import * as boxes from "#engine/table";
import { bringTables, type TableKit } from "#engine/table-kit";
import * as roles from "#twin/roles";
import * as sheet from "#twin/table";

export const TABLES: Partial<TableKit> = { boxes, sheet, roles };
/** For whoever writes a page that has come as a text. No word has brought that along then. */
export const bringThem = (): void => bringTables(TABLES);
