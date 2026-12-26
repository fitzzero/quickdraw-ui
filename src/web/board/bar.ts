// One bar, always in the same place. It says what is selected and what one can do with it. It never changes
// what a hand does. What is always there stands at its left end and never moves, and whatever comes and goes
// stands at the right. So a second press never hits another button than the first one.
import { type Icon, iconOf } from "#web/board/icons";

export interface Item {
  readonly icon: Icon;
  readonly says: string;
  readonly onPress: () => void;
  /** It's a switch, and this says whether it's on. */
  readonly isOn?: boolean;
  /** It shows its words on a phone, too, and it's always as wide, whatever it says. */
  readonly isName?: boolean;
  /** There is nothing to do for it right now. */
  readonly isOff?: boolean;
}
export class Bar {
  readonly element = document.createElement("div");
  private readonly groups: readonly HTMLElement[];
  /** Each button stays the same as long as it's there. Otherwise a press would take the focus away with it. */
  private readonly buttons = new Map<Icon, HTMLButtonElement>();
  private items: readonly Item[] = [];

  /**
   * `onPress` does what an item says. `isByHand` is false for a key: whoever came here with those wants to
   * stay here.
   */
  constructor(onPress: (find: () => Item | undefined, isByHand: boolean) => void) {
    const { element } = this;
    element.className = "bar";
    element.setAttribute("role", "toolbar");
    element.setAttribute("aria-label", "Board");
    this.groups = [0, 1, 2].map(() => document.createElement("div"));
    // The board keeps the focus while a hand presses here.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", ({ target, detail }) => {
      const pressed = target instanceof Element ? target.closest("button") : undefined;
      const icon = [...this.buttons].find(([, button]) => button === pressed)?.[0];
      const find = (): Item | undefined =>
        this.items.find((item) => item.icon === icon && !item.isOff);
      onPress(find, detail > 0);
    });
  }
  /** Each group stands apart from the next one. */
  show(groups: readonly (readonly Item[])[]): void {
    this.items = groups.flat();
    for (const [k, group] of this.groups.entries()) {
      put(
        group,
        (groups[k] ?? []).map((item) => this.buttonFor(item)),
      );
    }
    put(
      this.element,
      this.groups.filter(({ childElementCount }) => childElementCount > 0),
    );
  }
  private buttonFor({ icon, says, isOn, isName = false, isOff = false }: Item): HTMLElement {
    const button = this.buttons.get(icon) ?? newButton(icon, isName);
    this.buttons.set(icon, button);
    const words = button.lastElementChild;
    if (words && words.textContent !== says) {
      words.textContent = says;
      button.title = says;
    }
    button.setAttribute("aria-label", icon === "name" ? `Name: ${says}` : says);
    // One that can't be reached at all would lose the focus the moment there is nothing left to do.
    button.setAttribute("aria-disabled", String(isOff));
    if (isOn !== undefined) {
      button.setAttribute("aria-pressed", String(isOn));
    }
    return button;
  }
}
function newButton(icon: Icon, isName: boolean): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = iconOf(icon);
  button.append(document.createElement("span"));
  button.classList.toggle("name", isName);
  return button;
}
/** Leaves alone what is there already: an element that is taken out and put back loses the focus. */
function put(parent: HTMLElement, children: readonly HTMLElement[]): void {
  for (const old of [...parent.children]) {
    if (!children.some((child) => child === old)) {
      old.remove();
    }
  }
  for (const [k, child] of children.entries()) {
    if (parent.children[k] !== child) {
      parent.insertBefore(child, parent.children[k] ?? null);
    }
  }
}
