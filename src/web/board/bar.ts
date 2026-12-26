// One bar, always in the same place. It says what is selected and what one can do with it. It never changes
// what a hand does. What is always there stands at its left end and never moves, and whatever comes and goes
// stands at the right. So a second press never hits another button than the first one. What there is no room
// for goes behind "More".
import { Choose } from "#web/board/choose";
import { type Icon, iconOf } from "#web/board/icons";
import { put } from "#web/board/put";
import { share, type Shared } from "#web/board/share";
import { APART, EDGE, PAD } from "#web/board/style";

export interface Item {
  readonly icon: Icon;
  /** Its button stays the same one as long as this does. It's the sign, unless that can be another one. */
  readonly id?: string;
  readonly says: string;
  /** What a press does. */
  readonly onPress?: () => void;
  /** Or what a press opens: a panel with these. */
  readonly opens?: readonly Item[];
  /** It's a switch, and this says whether it's on. */
  readonly isOn?: boolean;
  /** It shows its words on a phone, too, and it's always as wide, whatever it says. */
  readonly isName?: boolean;
  /** There is nothing to do for it right now. */
  readonly isOff?: boolean;
  /** It isn't there right now. But it can come any moment, so the others leave it its room. */
  readonly isAway?: boolean;
}
/** What is always there, what is about the selection, and what comes and goes. */
export type Groups = readonly [
  always: readonly Item[],
  /** First a name, and then the most important ones first. */
  about: readonly [Item, ...Item[]],
  comes: readonly Item[],
];
const idOf = ({ id, icon }: Item): string => id ?? icon;

export class Bar {
  readonly element = document.createElement("div");
  private readonly choose = new Choose();
  private readonly parts: readonly [HTMLElement, HTMLElement, HTMLElement];
  /** Each button stays the same as long as it's there. Otherwise a press would take the focus away with it. */
  private readonly buttons = new Map<string, HTMLButtonElement>();
  /** How wide each of them is by itself, and how narrow a name can get. */
  private readonly widths = new Map<string, number>();
  private least = 0;
  /** How wide the bar may get. */
  private room = Number.POSITIVE_INFINITY;
  private groups: Groups | undefined;
  /** All that can be pressed right now, in the bar or in the panel. */
  private items: readonly Item[] = [];
  /** What the panel is open for. */
  private opened: string | undefined;

  /**
   * `onPress` hears about each press, and `press` does what the button says by then. `isByHand` is false for a
   * key: whoever came here with those wants to stay here.
   */
  constructor(onPress: (press: () => void, isByHand: boolean) => void) {
    const { element } = this;
    element.className = "bar";
    element.setAttribute("role", "toolbar");
    element.setAttribute("aria-label", "Board");
    this.parts = [newPart(), newPart(), newPart()];
    element.append(...this.parts, this.choose.element);
    // The board keeps the focus while a hand presses here.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", ({ target, detail }) => {
      const pressed = target instanceof Element ? target.closest("button") : undefined;
      const id = [...this.buttons].find(([, button]) => button === pressed)?.[0];
      if (id !== undefined) {
        onPress(() => this.press(id, detail > 0), detail > 0);
      }
    });
  }

  // --- what is in it

  show(groups: Groups): void {
    this.groups = groups;
    const [always, about, comes] = groups;
    const { count, name } = this.share(groups);
    const hidden = about.slice(count);
    const more: Item = { icon: "more", says: "More", opens: hidden };
    const seen = [...about.slice(0, count), ...(hidden.length > 0 ? [more] : [])];
    const all = [always, seen, comes.filter(({ isAway }) => !isAway)];
    this.items = [...all.flat(), ...hidden];
    // It closes when what it was open for is gone.
    const open = this.items.find((item) => idOf(item) === this.opened && !item.isOff);
    this.opened = open && idOf(open);
    for (const [k, part] of this.parts.entries()) {
      put(
        part,
        (all[k] ?? []).map((item) => this.buttonFor(item)),
      );
    }
    this.buttonFor(about[0]).style.width = `${name}px`;
    this.fill(open);
  }
  private fill(open: Item | undefined): void {
    const { above, choose } = this;
    if (open?.opens && above) {
      this.items = [...this.items, ...open.opens];
      const buttons = open.opens.map((item) => this.buttonFor(item));
      choose.show(open.says, buttons, above);
    } else {
      choose.hide();
    }
  }
  /** The window has another size. Only how wide it is counts here. */
  fit(): void {
    const { element, groups } = this;
    const room = (element.parentElement?.clientWidth ?? 0) - element.offsetLeft - EDGE;
    if (room !== this.room && groups) {
      this.room = room;
      this.widths.clear();
      this.least = Number.parseFloat(getComputedStyle(this.buttonFor(groups[1][0])).minWidth);
      this.show(groups);
    }
  }
  private share([always, [name, ...others], comes]: Groups): Shared {
    const sum = (items: readonly Item[]): number =>
      items.reduce((all, item) => all + this.widthOf(item), 0);
    const beside = sum(always) + APART + (comes.length > 0 ? sum(comes) + APART : 0);
    return share(this.room - PAD * 2 - beside, {
      ...{ name: this.widthOf(name), least: this.least },
      others: others.map((item) => this.widthOf(item)),
      more: this.widthOf({ icon: "more", says: "More" }),
    });
  }
  private widthOf(item: Item): number {
    const known = this.widths.get(idOf(item));
    if (known !== undefined) {
      return known;
    }
    const button = this.buttonFor(item);
    button.style.width = "";
    if (!this.isInBar(button)) {
      // Before it stands in the bar, it has no size.
      this.parts[1].append(button);
    }
    const { width } = button.getBoundingClientRect();
    this.widths.set(idOf(item), width);
    return width;
  }
  private isInBar(button: HTMLElement): boolean {
    return this.parts.some((part) => part === button.parentElement);
  }
  private buttonFor(item: Item): HTMLButtonElement {
    const { icon, says, isOn, isName = false, isOff = false, opens } = item;
    const id = idOf(item);
    const button = this.buttons.get(id) ?? newButton(isName);
    this.buttons.set(id, button);
    if (button.dataset["icon"] !== icon) {
      button.dataset["icon"] = icon;
      button.innerHTML = `${iconOf(icon)}<span></span>`;
    }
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
    if (opens) {
      button.setAttribute("aria-expanded", String(id === this.opened));
    }
    return button;
  }

  // --- pressing, and the panel

  private press(id: string, isByHand: boolean): void {
    const item = this.items.find((one) => idOf(one) === id);
    if (!item || item.isOff) {
      return;
    }
    const { opens = [], onPress } = item;
    // Whoever comes with keys begins where the box is now.
    const first = opens.find(({ isOn }) => isOn) ?? opens[0];
    if (!first || id === this.opened) {
      this.close();
      onPress?.();
      return;
    }
    this.open(id);
    if (!isByHand) {
      this.buttonFor(first).focus();
    }
  }
  get isOpen(): boolean {
    return this.opened !== undefined;
  }
  /** Closes the panel. Whoever was in there with the keyboard is at its button again. */
  close(): void {
    if (this.isOpen) {
      if (this.choose.element.matches(":focus-within")) {
        this.above?.focus();
      }
      this.open(undefined);
    }
  }
  private open(id: string | undefined): void {
    this.opened = id;
    if (this.groups) {
      this.show(this.groups);
    }
  }
  /** The button that the panel belongs to. What isn't in the bar itself was opened from "More". */
  private get above(): HTMLElement | undefined {
    const own = this.buttons.get(this.opened ?? "");
    return own && this.isInBar(own) ? own : this.buttons.get("more");
  }
}
const newPart = (): HTMLElement => {
  const part = document.createElement("div");
  part.className = "part";
  return part;
};
function newButton(isName: boolean): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.classList.toggle("name", isName);
  return button;
}
