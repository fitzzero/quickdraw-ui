// Where the boxes around a sketch lie, for whatever it draws beside them. That's where somebody sees them right now, and the
// engine has laid them out as if nothing were scrolled. So all that scrolls around a box counts here.
import { type Part, rectOf } from "#engine/given";
import { type Cell, scrollerOf } from "#engine/page";
import type { Rect } from "#engine/shape";
import type { Stage } from "#engine/sketch";

/** Where one sees a box of this part, from the corner of that. */
export function seenIn(part: Part, at: number, stage: Stage): Rect {
  const { list } = part;
  const rect = rectOf(part, at);
  let { x, y } = rect;
  const around = ({ place }: Cell): Cell | undefined => scrollerOf(list, place);
  for (let one = around(list.cells[at] as Cell); one; one = around(one)) {
    const by = stage.scrolledTo(part, one.at);
    // What lies on top without a scroller in it scrolls as a whole, and always down.
    if (one.box.scrolls !== undefined && one.along === 0) {
      x -= by;
    } else {
      y -= by;
    }
  }
  return { ...rect, x, y };
}
