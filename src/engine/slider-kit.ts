// What only a page with a slider needs: which numbers its knob goes through, its element with the rules for that in a style sheet, and what
// a player does with it while the page runs. The word `slider` brings all of it along, as `table` and `choice` do with their own. So an app
// without that word loads nothing of it, and whoever asks here gets nothing.
//
// A drawing that comes as a text has no such word. So whoever shows one brings along what it needs.
import type * as numbers from "#engine/slider";
import type * as looks from "#skin/slider";
import type * as twin from "#twin/slider";

export interface SliderKit {
  /** Which numbers its knob goes through, and where it stands among them. */
  readonly numbers: typeof numbers;
  /** What its line, the bar on that and its knob look like in a skin. */
  readonly looks: typeof looks;
  /** What it is as HTML, and its rules in a style sheet. */
  readonly twin: typeof twin;
  /** What a player does while the page runs, and only that player knows what it is: in a browser, it's `src/web/sliders.ts`. */
  readonly player: unknown;
}
let brought: Partial<SliderKit> = {};
export function bringSliders(kit: Partial<SliderKit>): void {
  brought = { ...brought, ...kit };
}
export const sliderKit = (): Partial<SliderKit> => brought;
