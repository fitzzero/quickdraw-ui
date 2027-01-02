// What the word `choice` brings along, for whatever shows the page. It takes this from `#choice-kit`, and package.json says which file
// that is: for the compiler it's this one, because it knows no player. And wherever it runs, it's the one of a player, with all of this
// and that player's own half. Today that's the browser's, `src/web/choice-kit.ts`.
import { bringChoices, type ChoiceKit } from "#engine/choice-kit";
import * as cells from "#engine/choice-cells";
import * as options from "#engine/options";
import * as twin from "#twin/choice";

export const CHOICES: Partial<ChoiceKit> = { cells, options, twin };
/** For whoever writes a page that has come as a text. No word has brought that along then. */
export const bringThem = (): void => bringChoices(CHOICES);
