// One bar, always in the same place. It says what is selected and what one can do with it. It never changes
// what a hand does.
import { type Icon, iconOf } from "#web/board/icons";

export interface Item {
  readonly icon: Icon;
  readonly says: string;
  readonly onPress: () => void;
  /** It's a switch, and this says whether it's on. */
  readonly isOn?: boolean;
  /** Only this one shows its words on a phone, too. */
  readonly isName?: boolean;
  readonly isOff?: boolean;
}
export class Bar {
  readonly element = document.createElement("div");
  private shown = "";
  constructor() {
    this.element.className = "bar";
    this.element.setAttribute("role", "toolbar");
    this.element.setAttribute("aria-label", "Board");
  }
  /** Each group stands apart from the next one. */
  show(groups: readonly (readonly Item[])[]): void {
    const said = JSON.stringify(groups);
    const items = groups.flat();
    if (said !== this.shown) {
      this.shown = said;
      this.element.replaceChildren(
        ...groups.filter(({ length }) => length > 0).map((group) => this.group(group)),
      );
    }
    for (const [k, button] of [...this.element.querySelectorAll("button")].entries()) {
      button.onclick = items[k]?.onPress ?? null;
    }
  }
  private group(items: readonly Item[]): HTMLElement {
    const group = document.createElement("div");
    for (const { icon, says, isOn, isName, isOff } of items) {
      const [button, words] = [document.createElement("button"), document.createElement("span")];
      button.type = "button";
      button.innerHTML = iconOf(icon);
      words.textContent = says;
      button.append(words);
      button.title = says;
      button.setAttribute("aria-label", isName ? `Name: ${says}` : says);
      button.classList.toggle("name", isName === true);
      button.disabled = isOff === true;
      if (isOn !== undefined) {
        button.setAttribute("aria-pressed", String(isOn));
      }
      group.append(button);
    }
    return group;
  }
}
