// What the word `slider` brings along, for whatever shows the page. It takes this from `#slider-kit`, and package.json says which file that
// is: for the compiler it's this one, because it knows no player. And wherever it runs, it's the one of a player, with all of this and
// that player's own half. Today that's the browser's, `src/web/slider-kit.ts`.
import * as numbers from "#engine/slider";
import { bringSliders, type SliderKit } from "#engine/slider-kit";
import * as looks from "#skin/slider";
import * as twin from "#twin/slider";

export const SLIDERS: Partial<SliderKit> = { numbers, looks, twin };
/** For whoever writes a page that has come as a text. No word has brought that along then. */
export const bringThem = (): void => bringSliders(SLIDERS);
