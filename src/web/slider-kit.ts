// The browser's half of a slider: what somebody does with its element, and what one sees of that. It comes along with the word `slider`,
// because package.json puts this file in the place of `#slider-kit`. So an app without any loads nothing of it.
import { bringSliders } from "#engine/slider-kit";
import { SLIDERS } from "#twin/slider-kit";
import * as player from "#web/sliders";

/** For the word itself, and for whoever shows a drawing that has come as a text. */
export const bringThem = (): void => bringSliders({ ...SLIDERS, player });
