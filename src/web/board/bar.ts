// A bar of buttons. A board has three of them: its tools, what is about the whole board, and what is about the selected
// box. What is always there stands at its left end and never moves, and whatever comes and goes stands at the right. So
// a second press never hits another button than the first one. What there is no room for goes behind "More".
import { Choose } from "#web/board/choose";
import { type Icon, iconOf } from "#web/board/icons";
import { put } from "#web/board/put";
import { share, type Shared } from "#web/board/share";
import { APART, PAD } from "#web/board/style";

export interface Item {
  readonly icon: Icon;
  /** Its button stays the same one as long as this does. It's the sign, unless that can be another one. */
  readonly id?: string;
  readonly says: string;
  /** What that is, for a screen reader. Without this, it's the name of something when it looks like one. */
  readonly is?: string;
  /** What else one should know, in small letters below that. Without room for all of these, the first ones go. */
  readonly also?: readonly string[];
  /** The key that does the same. It stands small beside the sign. */
  readonly letter?: string;
  /** One sees only its sign. A screen reader says its words, and so does the mouse. */
  readonly isSlim?: boolean;
  /** One sees only its words. */
  readonly isBare?: boolean;
  /** It stays on after the next thing that somebody does. A small lock shows that. */
  readonly isKept?: boolean;
  /** What a press does. */
  readonly onPress?: () => void;
  /** Or what a press opens: a panel with these. */
  readonly opens?: readonly Item[];
  /**
   * What stands above them in there, such as a field to type in. It stops the presses and the keys that are for
   * itself, or the bar takes them. While nothing is in the list, the panel still stays open for it.
   */
  readonly head?: HTMLElement;
  /** What stands below them in there, such as a row with several choices. It hears its presses itself, and nothing closes. */
  readonly below?: HTMLElement;
  /** They stand in a list of words, and not each of them with its sign above it. */
  readonly isList?: boolean;
  /** Called once its panel is closed again. */
  readonly onClose?: () => void;
  /** In such a list, it's only the words above those that belong together. */
  readonly isHeading?: boolean;
  /** It's a switch, and this says whether it's on. */
  readonly isOn?: boolean;
  /** It shows its words on a phone, too, and it's always as wide, whatever it says. */
  readonly isName?: boolean;
  /** There is nothing to do for it right now. */
  readonly isOff?: boolean;
  /** It isn't there right now. But it can come any moment, so the others leave it its room. */
  readonly isAway?: boolean;
}
/** What is in a bar. */
export interface Groups {
  /** What is always there, with a line between those that don't belong together. */
  readonly always?: readonly (readonly Item[])[];
  /** What is about the selection: first a name, and then the most important ones first. */
  readonly about?: readonly [Item, ...Item[]];
  /** What comes and goes. At most one of them is there at a time. The others are away. */
  readonly comes?: readonly Item[];
}
/** What it's called, and how its style knows it. */
export interface Named {
  readonly says: string;
  readonly className: string;
}
/** Whether a press on it opens the panel. With something above the list, it does so even when that is empty. */
const hasPanel = ({ opens = [], head, isOff }: Item): boolean =>
  !isOff && (head !== undefined || opens.length > 0);
const idOf = ({ id, icon }: Item): string => id ?? icon;
/** So much of the words about several stays. That's room enough for "12 pages". */
const WORDS = 80;
/** What there is no room for is in its panel. */
const MORE: Item = { icon: "more", says: "More", isSlim: true };

export class Bar {
  readonly element = document.createElement("div");
  private readonly choose = new Choose();
  private readonly parts: HTMLElement[] = [];
  /** Each button stays the same as long as it's there. Otherwise a press would take the focus away with it. */
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly headings = new Map<string, HTMLElement>();
  /** What each of them is for right now. */
  private readonly items = new Map<HTMLElement, Item>();
  /** How wide each of them is by itself. */
  private readonly widths = new Map<HTMLElement, number>();
  /** How wide the bar may get, and up to where in the window its panel has room. */
  private room = 0;
  private end = 0;
  private groups: Groups | undefined;
  /** The button that the panel is open for, and what is in there. */
  private opened: HTMLElement | undefined;
  private inside: Item | undefined;
  /** Somebody has opened it from its button, with the keyboard. */
  private isFromButton = false;

  /**
   * `onPress` hears about each press, and `press` does what the button says by then. `isByHand` is false for a
   * key: whoever came here with those wants to stay here.
   */
  constructor({ says, className }: Named, onPress: (press: () => void, isByHand: boolean) => void) {
    const { element } = this;
    element.className = `bar ${className}`;
    element.setAttribute("role", "toolbar");
    element.setAttribute("aria-label", says);
    element.append(this.choose.element);
    element.addEventListener("keydown", (event) => this.key(event));
    // The board keeps the focus while a hand presses here.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", ({ target, detail }) => {
      const button = target instanceof Element && target.closest("button");
      if (button) {
        onPress(() => this.press(button, detail > 0), detail > 0);
      }
    });
  }

  // --- what is in it

  show(groups: Groups): void {
    this.groups = groups;
    this.items.clear();
    const { always = [], about = [], comes = [] } = groups;
    const { count, name } = this.share(groups);
    const opens = about.slice(count);
    const own = [...about.slice(0, count), ...(opens.length > 0 ? [{ ...MORE, opens }] : [])];
    const all = [...always, own, comes.filter(({ isAway }) => !isAway)];
    for (const [k, items] of all.entries()) {
      put(
        this.partAt(k),
        items.map((item) => this.buttonFor(item)),
      );
    }
    this.parts.slice(all.length).forEach((part) => part.replaceChildren());
    if (about[0]) {
      this.buttonFor(about[0]).style.width = `${name}px`;
    }
    this.fill();
    this.stop();
  }
  private partAt(k: number): HTMLElement {
    const { parts, choose } = this;
    const part = parts[k] ?? document.createElement("div");
    if (!parts[k]) {
      part.className = "part";
      parts[k] = part;
      choose.element.before(part);
    }
    return part;
  }
  /** This button says something else, and nothing else in the bar changes for that. */
  tell(id: string, says: string): void {
    const button = this.buttons.get(id);
    const item = button && this.items.get(button);
    const { groups } = this;
    if (item && item.says !== says) {
      const now = { ...item, says };
      this.buttonFor(now);
      // Once a panel opens, all of it is shown again.
      this.groups = groups && {
        ...groups,
        always: (groups.always ?? []).map((items) =>
          items.map((one) => (one === item ? now : one)),
        ),
      };
    }
  }
  /** The panel closes when what it was open for is gone. */
  private fill(): void {
    const { opened, items, choose, inside, end } = this;
    const item = opened && items.get(opened);
    this.inside = item && hasPanel(item) ? item : undefined;
    this.opened = this.inside && opened;
    for (const [button, { opens }] of items) {
      if (opens) {
        button.setAttribute("aria-expanded", String(button === this.opened));
      }
    }
    const { says = "", opens = [], ...how } = this.inside ?? {};
    const all = opens.map((one) => (one.isHeading ? this.headingFor(one) : this.buttonFor(one)));
    choose.show(says, all, this.above, { ...how, end });
    const isStill = inside && this.inside && idOf(inside) === idOf(this.inside);
    if (!isStill) {
      inside?.onClose?.();
    }
  }
  /** It can be so wide now, and its panel can go as far to the right as `end`. */
  fit(room: number, end: number): void {
    const { groups } = this;
    if (room !== this.room || end !== this.end) {
      [this.room, this.end] = [room, end];
      this.widths.clear();
      if (groups) {
        this.show(groups);
      }
    }
  }
  private share({ always = [], about, comes = [] }: Groups): Shared {
    if (!about) {
      return { count: 0, name: 0 };
    }
    const [first, ...rest] = about;
    const widthOf = (item: Item): number => this.widthOf(item);
    const sum = (items: readonly Item[]): number =>
      items.reduce((all, item) => all + widthOf(item), 0);
    // They come in the same place, one after the other. So it's as wide as the widest of them, and nothing moves.
    const place = Math.max(0, ...comes.map(widthOf));
    const left = always.reduce((all, items) => all + sum(items) + APART, 0);
    const beside = left + (comes.length > 0 ? place + APART : 0);
    const room = this.room - PAD * 2 - beside;
    const [name, more, others] = [widthOf(first), widthOf(MORE), rest.map(widthOf)];
    // With half of its room, one still reads how a name begins, and a thumb hits it. Of several, one reads how many pages
    // they are, unless the button beside that would have to go: with that one, a finger is done with them.
    const least =
      first.icon === "name" ? name / 2 : Math.min(name, WORDS, room - more - (others[0] ?? 0));
    return share(room, { name, least, others, more });
  }
  private widthOf(item: Item): number {
    const button = this.buttonFor(item);
    let wide = this.widths.get(button);
    if (wide === undefined) {
      button.style.width = "";
      if (!button.closest(".part")) {
        // Before it stands in the bar, it has no size.
        this.partAt(0).append(button);
      }
      wide = button.getBoundingClientRect().width;
      this.widths.set(button, wide);
    }
    return wide;
  }
  private headingFor(item: Item): HTMLElement {
    const heading = this.headings.get(idOf(item)) ?? document.createElement("div");
    this.headings.set(idOf(item), heading);
    heading.setAttribute("role", "heading");
    heading.setAttribute("aria-level", "2");
    heading.textContent = item.says;
    return heading;
  }
  private buttonFor(item: Item): HTMLButtonElement {
    const { icon, says, also = [], isOn, isName = false, isOff = false, letter = "" } = item;
    const id = idOf(item);
    const button = this.buttons.get(id) ?? newButton(item);
    this.buttons.set(id, button);
    this.items.set(button, item);
    if (button.dataset["icon"] !== icon) {
      button.dataset["icon"] = icon;
      button.innerHTML = `${iconOf(icon)}<span></span><kbd aria-hidden="true"></kbd>`;
    }
    const words = button.querySelector("span");
    const more = also.length > 0 ? [smallOf(also)] : [];
    if (words && words.textContent !== `${says}${more[0]?.textContent ?? ""}`) {
      words.replaceChildren(says, ...more);
      button.title = letter === "" ? wholeOf(item) : `${wholeOf(item)} (${letter})`;
      if (!isName) {
        this.widths.delete(button);
      }
    }
    // One that can't be reached at all would lose the focus the moment there is nothing left to do.
    button.setAttribute("aria-disabled", String(isOff));
    if (isOn !== undefined) {
      button.setAttribute("aria-pressed", String(isOn));
    }
    this.mark(button, item);
    return button;
  }
  /** What a screen reader says, and beside the sign its key, or a lock for as long as it's kept. */
  private mark(button: HTMLElement, item: Item): void {
    const { icon, is = "Name", letter = "", isKept = false } = item;
    const label = `${icon === "name" ? `${is}: ` : ""}${wholeOf(item)}${isKept ? ", kept" : ""}`;
    if (button.getAttribute("aria-label") !== label) {
      button.setAttribute("aria-label", label);
    }
    const key = button.querySelector("kbd");
    const shown = isKept ? "lock" : letter;
    if (key && key.dataset["shown"] !== shown) {
      key.dataset["shown"] = shown;
      key.innerHTML = isKept ? iconOf("lock") : letter;
    }
  }

  // --- keys

  /** The buttons that stand in the bar itself. */
  private get all(): readonly HTMLButtonElement[] {
    return this.parts.flatMap((part) => [...part.querySelectorAll("button")]);
  }
  /** With Tab one comes to the bar once, and from there the arrows go along it. */
  private stop(at?: HTMLElement): void {
    const { all } = this;
    const own = at ?? all.find((one) => one.tabIndex === 0) ?? all[0];
    all.forEach((one) => {
      one.tabIndex = one === own ? 0 : -1;
    });
  }
  private key(event: KeyboardEvent): void {
    const { all } = this;
    const k = all.findIndex((one) => one === event.target);
    const to = { ArrowLeft: k - 1, ArrowRight: k + 1, Home: 0, End: all.length - 1 }[event.key];
    const next = k < 0 || to === undefined ? undefined : all[to];
    if (next) {
      event.preventDefault();
      event.stopPropagation();
      this.stop(next);
      next.focus();
    }
  }

  // --- pressing, and the panel

  private press(button: HTMLElement, isByHand: boolean): void {
    const item = this.items.get(button);
    if (!item || item.isOff) {
      return;
    }
    if (hasPanel(item) && button !== this.opened) {
      this.isFromButton = !isByHand;
      this.open(button);
      const { head, opens = [] } = item;
      if (head) {
        // The keyboard of a phone would lie over the list. There, somebody presses the field for it.
        if (!matchMedia("(pointer: coarse)").matches) {
          head.focus();
        }
        return;
      }
      // Whoever comes with keys begins where the box is now.
      const first = opens.find(({ isOn }) => isOn) ?? opens[0];
      if (first && !isByHand) {
        this.buttonFor(first).focus();
      }
    } else {
      this.close();
      item.onPress?.();
    }
  }
  /** Opens the panel of the button with this sign, or closes it again. That's for a key of the board. */
  turn(icon: Icon): void {
    const button = this.buttons.get(icon);
    if (button) {
      this.press(button, true);
    }
  }
  get isOpen(): boolean {
    return this.opened !== undefined;
  }
  /** Somebody types in the panel. */
  get isTyping(): boolean {
    return this.inside?.head?.matches(":focus") === true;
  }
  /** Closes the panel. Whoever has come from its button with the keyboard is there again. */
  close(): void {
    if (this.isOpen) {
      if (this.isFromButton && this.choose.element.matches(":focus-within")) {
        this.above?.focus();
      }
      this.open(undefined);
    }
  }
  private open(button: HTMLElement | undefined): void {
    this.opened = button;
    if (this.groups) {
      this.show(this.groups);
    }
  }
  /** The button of the bar that the panel belongs to. Everything else was opened from "More". */
  private get above(): HTMLElement | undefined {
    return this.opened?.closest(".part") ? this.opened : this.buttons.get("more");
  }
}
/** The last one comes first, and the others stand to its left. Those that would begin another line don't show. */
function smallOf(all: readonly string[]): HTMLElement {
  const small = document.createElement("small");
  for (const one of [...all].reverse()) {
    const words = document.createElement("span");
    words.textContent = one;
    small.append(words);
  }
  return small;
}
/** In one sentence. */
const wholeOf = ({ says, also }: Item): string => (also ? `${says}, ${also.join(" ")}` : says);
function newButton({ isName = false, isSlim = false, isBare = false }: Item): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.classList.toggle("name", isName);
  button.classList.toggle("slim", isSlim);
  button.classList.toggle("bare", isBare);
  return button;
}
