// The last line of the editor: what one does the most with what is selected, and behind three dots all of it.
import { allOf, type Doing, mainOf } from "#web/board/acts";
import { button, make } from "#web/board/layer-parts";
import { type Popup, rectOf } from "#web/board/popup";
import { put } from "#web/board/put";

const SHORT: Readonly<Record<string, string>> = { "Say something": "Say" };

export class ActsPart {
  readonly element = make("div", "acts");
  private readonly doing: Doing;
  private readonly more = button("More", "", "more");
  /** Each button stays the same as long as it's there. Otherwise a press would take the focus away with it. */
  private readonly buttons = new Map<string, HTMLButtonElement>();

  constructor(doing: Doing, popup: Popup) {
    this.doing = doing;
    const { element, more } = this;
    element.setAttribute("role", "group");
    element.setAttribute("aria-label", "What one can do with it");
    more.setAttribute("aria-haspopup", "menu");
    element.addEventListener("click", ({ target, detail }) => {
      const pressed = target instanceof Element ? target.closest("button") : null;
      if (pressed === more) {
        const isOpen = popup.isFor(more);
        popup.close();
        if (!isOpen) {
          popup.open("All of it", allOf(doing), rectOf(more), {
            owner: more,
            isByHand: detail > 0,
          });
        }
        return;
      }
      const act = mainOf(doing).find(({ says }) => this.buttons.get(says) === pressed);
      act?.onChoose();
    });
  }
  show(): void {
    const { element, doing, buttons, more } = this;
    const all = mainOf(doing).map(({ says, icon, letter }) => {
      const one = buttons.get(says) ?? button(says, "", icon);
      buttons.set(says, one);
      // There is little room for each of them.
      one.querySelector("span")?.replaceChildren(SHORT[says] ?? says);
      one.title = letter === undefined ? says : `${says} (${letter})`;
      return one;
    });
    // Of a sentence and an arrow, that's all of it already.
    const { picked, several } = doing.surface;
    put(element, picked === undefined && several.length === 0 ? all : [...all, more]);
  }
}
