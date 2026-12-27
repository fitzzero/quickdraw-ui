// What comes of whatever somebody does in the editor. Each of these is one step for whoever takes it back.
import type { Doing } from "#web/board/acts";
import { elsewhere, say, tell, writeIn } from "#web/board/changes";
import type { LayerWays } from "#web/board/layer";
import { look, set } from "#web/board/layer-asks";
import type { Panel } from "#web/board/panel";
import { pressAsPart } from "#web/board/parts";
import { remarkAt } from "#web/board/remark";
import { addState } from "#web/board/state-items";
import { goToPart } from "#web/board/uses";
import type { Surface } from "#web/board/surface";

export function waysFor(doing: Doing, panel: Panel): Omit<LayerWays, "close" | "leave"> {
  const { surface, clipboard } = doing;
  return {
    ...{ doing, popup: panel.bars.popup, zoom: () => surface.view.zoom },
    look: (ask) => look(surface, ask),
    want: (ask) => set(surface, ask),
    call: (words) => call(surface, panel, words),
    say: (words) => sayIn(surface, words),
    remark: (words) => remarkAt(surface, surface.picked, words),
    elsewhere: () => elsewhere(surface),
    addState: (words) => addState(surface, surface.picked ?? "", words),
    ...{ visit: () => goToPart(surface), part: () => pressAsPart(surface) },
    copyAddress: () => clipboard.copyWords(surface.selected ?? ""),
  };
}
function sayIn(surface: Surface, words: string): void {
  const { picked, noted } = surface;
  const at = surface.sentences.named(noted)?.rect;
  if (picked !== undefined) {
    writeIn(surface, picked, words);
  } else if (noted !== undefined && at) {
    say(surface, noted, words, [at.x, at.y]);
  }
}
/** Two boxes beside each other can't have the same name. So the second one gets a number, and one hears that. */
function call(surface: Surface, panel: Panel, words: string): void {
  const { picked, led } = surface;
  if (led !== undefined) {
    tell(surface, led, words, false);
  } else if (picked !== undefined) {
    writeIn(surface, picked, words, true);
    const [wanted, name = ""] = [words.trim(), surface.picked?.split(".").at(-1)];
    const isTaken = name.startsWith(`${wanted} `) && /^\d+$/.test(name.slice(wanted.length + 1));
    if (isTaken && wanted !== "") {
      panel.say(`There is a "${wanted}" already, so this one is "${name}".`);
    }
  }
}
