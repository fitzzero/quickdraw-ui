// What the word `table` brings along, for a drawing that has no words: one that an app has saved as data. It has a door of its own, so a
// page without a table loads nothing of it.
import { bringThem } from "#table-kit";

/**
 * Brings along what a table needs. Call it before you show a drawing that comes as data, such as from a JSON file. The word `table` in
 * typed code does that by itself, and so does the text of `writeData`.
 */
export const bringTables = (): void => bringThem();
