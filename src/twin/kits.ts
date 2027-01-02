// A drawing that comes as a text has no word that could bring anything along. So whoever writes such a page brings all that any drawing
// can need, but for what a player does with it.
import { bringThem as bringChoices } from "#twin/choice-kit";
import { bringThem as bringSliders } from "#twin/slider-kit";
import { bringThem as bringTables } from "#twin/table-kit";

export function bringThem(): void {
  bringTables();
  bringChoices();
  bringSliders();
}
