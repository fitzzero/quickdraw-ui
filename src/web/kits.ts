// A drawing that comes as a text has no word that could bring anything along. So whoever shows such a page brings all that any drawing
// can need, and with it what the browser does for that.
import { bringThem as bringChoices } from "#web/choice-kit";
import { bringThem as bringSliders } from "#web/slider-kit";
import { bringThem as bringTables } from "#web/table-kit";

export type { Choices } from "#web/choices";
export type * as sliders from "#web/sliders";
export type { Tables } from "#web/tables";
export function bringThem(): void {
  bringTables();
  bringChoices();
  bringSliders();
}
