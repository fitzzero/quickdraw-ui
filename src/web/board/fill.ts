// What stands in the three bars of a board right now, and beside what that of the selection does.
import { rectOnPane } from "#board/view";
import { wordsSeen } from "#web/board/arrow-words";
import { Bars } from "#web/board/bars";
import type { Clipboard } from "#web/board/clipboard";
import { itemsOf, where } from "#web/board/commands";
import type { Field } from "#web/board/field";
import { footOf, inOne } from "#web/board/foot";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";
import { toolsOf } from "#web/board/toolbar";

export function fill(bars: Bars, surface: Surface, field: Field, clipboard: Clipboard): void {
  const { pane, act, tools, talk } = surface;
  const isNarrow = pane.wide < WIDE;
  // Whoever types, or pulls something, has no hand left for that. It would only be in the way of whoever is about to draw,
  // or points at boxes for a thread.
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
/** Beside a box, a sentence, or the words of an arrow. */
export function placeAbout(bars: Bars, surface: Surface): void {
  const { picked, pane } = surface;
  bars.place(whereSelected(surface), picked?.includes(".") === false, pane);
}
/** Where one sees what is selected, in the window. */
function whereSelected(surface: Surface): ReturnType<typeof where> {
  const { picked, noted, led, view, pane, sentences } = surface;
  if (picked !== undefined) {
    return where(surface, picked);
  }
  const words = sentences.from(view.zoom).find(({ id }) => id === noted)?.rect;
  return words
    ? rectOnPane(view, pane, words)
    : led === undefined
      ? undefined
      : wordsSeen(surface).get(led);
}
