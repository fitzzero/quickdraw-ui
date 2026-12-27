// What stands in the three bars of a board right now, and beside what that of the selection does.
import { Bars } from "#web/board/bars";
import type { Clipboard } from "#web/board/clipboard";
import { itemsOf } from "#web/board/commands";
import type { Field } from "#web/board/field";
import { footOf, inOne, inPercent } from "#web/board/foot";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";
import { toolsOf } from "#web/board/toolbar";
import { whereSelected } from "#web/board/where-selected";

export function fill(bars: Bars, surface: Surface, field: Field, clipboard: Clipboard): void {
  const { pane, act, tools, talk } = surface;
  const isNarrow = pane.wide < WIDE;
  // Whoever types, or pulls something, has no hand left for that. It would only be in the way of whoever is about to
  // draw, or points at boxes for a thread.
  const isElsewhere = !tools.isSelecting || talk?.isWriting === true;
  const isBusy = field.isOpen || act !== undefined || isElsewhere;
  const about = isBusy ? undefined : itemsOf(surface, field, clipboard);
  bars.show({
    tools: toolsOf(surface, Bars.countIn(pane.wide)),
    // There is only room for one of the two in a narrow window.
    foot:
      isNarrow && about ? undefined : footOf(surface, clipboard, isNarrow, () => bars.keys.turn()),
    about: isNarrow && about ? inOne(about, surface, clipboard) : about,
    tool: tools.now,
  });
  if (field.isOpen) {
    bars.close();
  }
}
/** Right before a picture: the bar of the selection goes along with that, and one reads how near one is now. */
export function place(bars: Bars, surface: Surface): void {
  const { picked, pane, view } = surface;
  bars.place(whereSelected(surface), picked?.includes(".") === false, pane);
  bars.foot.tell("zoom", inPercent(view.zoom));
}
