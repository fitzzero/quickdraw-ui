// What one chooses from a list in the editor, such as what a box is.
import { iconOf } from "#web/board/icons";
import { button } from "#web/board/layer-parts";
import { type Option, type Popup, rectOf } from "#web/board/popup";

/** One of several, such as what a box is. It opens a list. */
export class ListPart {
  readonly element: HTMLButtonElement;
  private readonly says: string;
  private options: readonly Option[] = [];
  private sign = "";

  constructor(says: string, popup: Popup) {
    [this.element, this.says] = [button(says, "pick"), says];
    const { element } = this;
    element.setAttribute("aria-haspopup", "listbox");
    element.addEventListener("click", ({ detail }) => {
      if (popup.isFor(element)) {
        popup.close();
      } else {
        popup.open(says, this.options, rectOf(element), { owner: element, isByHand: detail > 0 });
      }
    });
  }
  /** `now` is what it says when none of them is on. */
  show(options: readonly Option[], now = ""): void {
    const { element, says } = this;
    this.options = options;
    const chosen = options.find(({ isOn }) => isOn);
    const sign = `${chosen?.icon ?? ""}${chosen?.says ?? now}`;
    if (sign !== this.sign) {
      this.sign = sign;
      element.innerHTML = `${chosen?.icon ? iconOf(chosen.icon) : ""}<span></span>${iconOf("down")}`;
      element.querySelector("span")?.append(chosen?.says ?? now);
      element.setAttribute("aria-label", `${says}: ${chosen?.says ?? now}`);
    }
  }
}
