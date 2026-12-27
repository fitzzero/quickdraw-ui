// What stands in the three bars of a board right now, and beside what that of the selection does.
import type { Rect } from "#board/rect";
import { onPane } from "#board/view";
import { wordsSeen } from "#web/board/arrow-words";
import { Bars } from "#web/board/bars";
import type { Clipboard } from "#web/board/clipboard";
import { itemsOf, where } from "#web/board/commands";
import type { Field } from "#web/board/field";
import { footOf } from "#web/board/foot";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";
import { toolsOf } from "#web/board/toolbar";

export function fill(bars: Bars, surface: Surface, field: Field, clipboard: Clipboard): void {
  const { wide } = surface.pane;
  const onKeys = (): void => bars.keys.turn();
  bars.show({
    tools: toolsOf(surface, Bars.countIn(wide)),
    foot: footOf(surface, clipboard, wide < WIDE, onKeys),
    // Whoever types, or pulls something, has no hand left for that.
    about: field.isOpen || surface.act ? undefined : itemsOf(surface, field, clipboard),
    tool: surface.tools.now,
  });
  if (field.isOpen) {
    bars.close();
  }
}
/** Where one sees what is selected, in the window: a box, a sentence, or the words of an arrow. */
export function placeAbout(bars: Bars, surface: Surface): void {
  const { picked, pane } = surface;
  bars.place(whereSelected(surface), picked?.includes(".") === false, pane);
}
function whereSelected(surface: Surface): Rect | undefined {
  const { picked, noted, led, view, pane, sentences } = surface;
  if (picked !== undefined) {
    return where(surface, picked);
  }
  const words = sentences.from(view.zoom).find(({ id }) => id === noted)?.rect;
  if (words) {
    const [x, y] = onPane(view, pane, [words.x, words.y]);
    return { x, y, wide: words.wide * view.zoom, high: words.high * view.zoom };
  }
  return led === undefined ? undefined : wordsSeen(surface).get(led);
}
