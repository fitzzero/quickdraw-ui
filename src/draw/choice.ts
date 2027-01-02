// What the word `choice` brings along, for a drawing that has no words: one that an app has saved as data. It has a door of its own, so a
// page without a choice loads nothing of it.
import { bringThem } from "#choice-kit";

/**
 * Brings along what a choice needs. Call it before you show a drawing that comes as data, such as from a JSON file. The word `choice` in
 * typed code does that by itself, and so does the text of `writeData`.
 */
export const bringChoices = (): void => bringThem();
