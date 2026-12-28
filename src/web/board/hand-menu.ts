// The menu at the hand: a right click, or a finger that rests, asks what one can do with whatever is there.
import { joined } from "#board/several";
import { allOf, boardOf, type Doing } from "#web/board/acts";
import type { Panel } from "#web/board/panel";
import { rectAt } from "#web/board/popup";
import type { Press } from "#web/board/press";
import { isAmong, nameAt } from "#web/board/take-several";

/** It's about what is below the hand, so that gets selected. On free ground, it's about the whole board. */
export function openMenu(doing: Doing, { bars, canvas }: Panel, press: Press): void {
  const { surface } = doing;
  if (!surface.canDraw) {
    return;
  }
  const { at, target, noted, led } = press;
  const words = noted ?? led;
  const name = nameAt(press);
  if (press.isAdding && name !== undefined) {
    // A finger that rests on one more means that one as well.
    surface.take(joined(surface.names, [name]));
  } else if (isAmong(surface, press)) {
    // It's about all of them.
  } else if (words === undefined) {
    surface.pick(target?.path);
  } else {
    surface.note(words);
  }
  const { left, top } = canvas.getBoundingClientRect();
  const all = surface.selected === undefined ? boardOf(doing) : allOf(doing);
  bars.popup.open("What one can do", all, rectAt([at[0] + left, at[1] + top]));
}
