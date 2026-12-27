// What stands in the three bars of a board right now, and beside what that of the selection does.
import { rectOnPane } from "#board/view";
import { wordsSeen } from "#web/board/arrow-words";
import { Bars } from "#web/board/bars";
import type { Clipboard } from "#web/board/clipboard";
import { itemsOf, linesAbove, where } from "#web/board/commands";
import type { Field } from "#web/board/field";
import { type Below, footOf, inOne, inPercent } from "#web/board/foot";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";
import { toolsOf } from "#web/board/toolbar";

interface With {
  readonly field: Field;
  readonly clipboard: Clipboard;
  readonly inks: Below;
  /** The editor is open. Everything about the selection stands in there then. */
  readonly isEdited: boolean;
}
export function fill(
  bars: Bars,
  surface: Surface,
  { field, clipboard, inks, isEdited }: With,
): void {
  const { pane, act, tools, talk } = surface;
  const isNarrow = pane.wide < WIDE;
  // Whoever types, or pulls something, has no hand left for that. It would only be in the way of whoever is about to
  // draw, or points at boxes for a thread.
  const isElsewhere = !tools.isSelecting || talk?.isWriting === true;
  const isBusy = isEdited || field.isOpen || act !== undefined || isElsewhere;
  const about = isBusy ? undefined : itemsOf(surface, field, clipboard);
  const menu = { isNarrow, inks, onKeys: () => bars.keys.turn() };
  bars.show({
    tools: toolsOf(surface, Bars.countIn(pane.wide)),
    // There is only room for one of the two in a narrow window.
    foot: isNarrow && about ? undefined : footOf(surface, clipboard, menu),
    about: isNarrow && about ? inOne(about, surface, clipboard) : about,
    // Whoever only selects needs no words for that, unless they have begun to pull something.
    hints: tools.isSelecting ? (act?.hints ?? tools.now.hints) : tools.now.hints,
  });
  if (field.isOpen) {
    bars.close();
  }
}
/** Right before a picture: the bar of the selection goes along with that, and one reads how near one is now. */
export function place(bars: Bars, surface: Surface): void {
  const { picked, pane, view } = surface;
  bars.place(whereSelected(surface), picked === undefined ? [] : linesAbove(surface, picked), pane);
  bars.foot.tell("zoom", inPercent(view.zoom));
}
/** Where one sees what is selected, in the window: a box, a sentence, or the words of an arrow. */
function whereSelected(surface: Surface): ReturnType<typeof where> {
  const { picked, noted, led, view, pane, sentences } = surface;
  if (picked !== undefined) {
    return where(surface, picked);
  }
  if (led !== undefined) {
    return wordsSeen(surface).get(led);
  }
  const words = noted && sentences.from(view.zoom).find(({ id }) => id === noted)?.rect;
  return words ? rectOnPane(view, pane, words) : undefined;
}
