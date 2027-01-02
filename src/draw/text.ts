// The words that code gives to a text where some of them stand out. This is a door of its own, for a page whose drawing comes as data: it
// doesn't lead to the words of a drawing.
import type { Press } from "#draw/needs";
import type { AMONG } from "#draw/sentences";
import { linked, type Linked } from "#engine/linked";
import type { Words } from "#engine/marks";

export type { Linked } from "#engine/linked";
export type { Words } from "#engine/marks";
export { bold, code, words } from "#marks/words";

/**
 * A link in a text: `words("See ", link("the plan", "/plans/7"))`. It leads to an address, or in the place of that, a function says
 * what a press does. An address that would run something, such as `javascript:`, leaves only the words.
 */
export const link = (says: string | Words, to: string | Press): Linked<typeof AMONG> =>
  linked({ says, to });
