// What only a page with a choice needs: what there is to choose from, its element with the rules for that in a style sheet, and what a
// player does with it while the page runs. The word `choice` brings all of it along, as `table` does with its own. So an app without
// that word loads nothing of it, and whoever asks here gets nothing.
//
// A drawing that comes as a text has no such word. So whoever shows one brings along what it needs.
import type * as cells from "#engine/choice-cells";
import type * as options from "#engine/options";
import type * as twin from "#twin/choice";

export interface ChoiceKit {
  /** Synthesized `<Choice>.Options` popup cells and room bounds. */
  readonly cells: typeof cells;
  /** What there is to choose from right now, and which one is chosen. */
  readonly options: typeof options;
  /** What it is as HTML, and its rules in a style sheet. */
  readonly twin: typeof twin;
  /** What a player does while the page runs, and only that player knows what it is: in a browser, it's `Choices`. */
  readonly player: unknown;
}
let brought: Partial<ChoiceKit> = {};
export function bringChoices(kit: Partial<ChoiceKit>): void {
  brought = { ...brought, ...kit };
}
export const choiceKit = (): Partial<ChoiceKit> => brought;
