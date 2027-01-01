// What a board brings along for its drawings. They are no code, so no word in them has done that. And it only takes what it needs to lay
// them out and to draw them: nobody uses anything there.
import { bringSliders } from "#engine/slider-kit";
import * as boxes from "#engine/table";
import { bringTables } from "#engine/table-kit";
import * as looks from "#skin/slider";

export function bringThem(): void {
  bringTables({ boxes });
  bringSliders({ looks });
}
