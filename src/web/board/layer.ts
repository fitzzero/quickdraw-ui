// The editor: everything that a drawing says about what is selected, always in the same shape and in the same order. What
// doesn't fit a kind isn't there. It only shows and asks. What comes of that, whoever has made it knows.
import { type About, hasState, type Order } from "#board/about";
import { isScreen, type Screen, SCREENS } from "#board/screens";
import type { Doing } from "#web/board/acts";
import { type Icon, iconOf } from "#web/board/icons";
import { ActsPart } from "#web/board/layer-acts";
import { type Asked, Lines, type Spots } from "#web/board/layer-lines";
import { button, make } from "#web/board/layer-parts";
import { type AboutSeveral, chipsFor, fillAll, optionsOf } from "#web/board/layer-several";
import { type AboutField, fillField } from "#web/board/layer-typed";
import { tell } from "#web/board/put";

export interface LayerWays extends Asked {
  readonly doing: Doing;
  readonly copyAddress: () => void;
  readonly close: () => void;
  /** Whoever is done in here is at the board again. */
  readonly leave: () => void;
}
/** Everything there is to say about a box right now. */
export interface AboutBox {
  readonly about: About;
  readonly remark: string;
  /** The address of the part that it repeats. */
  readonly part: string | undefined;
  readonly made: AsPart | undefined;
  /** Only for a field or a switch. */
  readonly field: AboutField | undefined;
  readonly canStand: (spots: Spots) => boolean;
  /** The board knows another place for it. */
  readonly hasOthers: boolean;
}
/** What one can do with it as a part: make one out of it, or go to the pages that show it. */
export interface AsPart {
  readonly says: string;
  readonly does: string;
  readonly icon: Icon;
}
/** How the boxes in one can follow each other. */
const ORDERS: Readonly<Record<Order, { readonly says: string; readonly means?: string }>> = {
  list: { says: "List", means: "Opens on a press" },
  row: { says: "Row" },
  column: { says: "Column" },
  table: { says: "Table", means: "All rows in it line up, column by column" },
};
const isField = (target: EventTarget | null): boolean =>
  target instanceof Element && target.matches("input, textarea");

export class Layer {
  readonly element = make("section", "layer");
  private readonly ways: LayerWays;
  private readonly lines: Lines;
  private readonly byName: readonly (readonly [name: string, line: HTMLElement])[];
  private readonly acts: ActsPart;
  private readonly sign = make("i");
  /** In the place of a name, for several that have none together. */
  private readonly count = make("b", "count");
  private readonly address = make("code");
  private readonly copy = button("Copy its address", "small", "copy");

  constructor(ways: LayerWays) {
    [this.ways, this.lines, this.acts] = [
      ways,
      new Lines(ways),
      new ActsPart(ways.doing, ways.popup),
    ];
    this.byName = this.lines.all();
    const { element, lines, copy } = this;
    element.hidden = true;
    element.tabIndex = -1;
    element.setAttribute("role", "form");
    const cross = button("Close", "small", "close");
    [cross.title, copy.title] = ["Close (E)", "Copy its address"];
    cross.addEventListener("click", () => ways.close());
    copy.addEventListener("click", () => ways.copyAddress());
    element.append(
      make("div", "top", this.sign, lines.name.element, this.count, cross),
      make("div", "address", this.address, copy),
      ...this.byName.map(([, line]) => line),
      this.acts.element,
    );
    this.listen();
  }
  private listen(): void {
    const { element, lines } = this;
    // The board keeps the focus while a hand presses on a button in here, and a field gets it.
    element.addEventListener("mousedown", (event) => {
      if (!isField(event.target)) {
        event.preventDefault();
      }
    });
    element.addEventListener("pointerdown", (event) => event.stopPropagation());
    // Whatever somebody has typed counts before what a button does.
    element.addEventListener(
      "click",
      ({ target }) => {
        const field = lines.fields.find(({ isTyped }) => isTyped);
        if (field && target !== field.element) {
          field.take();
        }
      },
      { capture: true },
    );
    element.addEventListener("keydown", (event) => this.key(event));
  }
  private key(event: KeyboardEvent): void {
    const field = this.lines.fields.find((one) => one.element === event.target);
    const isOwn = this.keyOf(event, field);
    if (isOwn) {
      event.preventDefault();
    }
    if (isOwn || field) {
      // In a field, all others are for the letters, and none of them for the board.
      event.stopPropagation();
    }
  }
  /** Says whether it was one of the editor's. */
  private keyOf(event: KeyboardEvent, field: Lines["fields"][number] | undefined): boolean {
    const { key, shiftKey, isComposing, ctrlKey, metaKey, altKey } = event;
    const { ways } = this;
    if (key === "F2") {
      this.focus();
    } else if (key === "Escape") {
      field?.forget();
      ways.leave();
    } else if (key === "Enter" && field && !shiftKey && !isComposing) {
      field.take();
      ways.leave();
    } else if (key.toLowerCase() === "e" && !field && !(ctrlKey || metaKey || altKey)) {
      ways.close();
    } else {
      return false;
    }
    return true;
  }
  /** Goes into the name, with all of it marked. */
  focus(): void {
    this.lines.name.element.focus({ preventScroll: true });
  }

  /** What it's about: its sign, what one calls it, and where it is. A sentence has no address. */
  private head(icon: Icon, name: string, address?: string): void {
    const { sign, lines, element, copy } = this;
    element.setAttribute("aria-label", `Everything about ${name}`);
    if (sign.dataset["of"] !== icon) {
      [sign.dataset["of"], sign.innerHTML] = [icon, iconOf(icon)];
    }
    lines.name.show(name);
    tell(this.address, address ?? "A sentence beside the pages");
    copy.hidden = address === undefined;
    this.acts.show();
  }
  /** Only these lines are there. The empty name is that of the lines between them. */
  private only(isThere: Readonly<Record<string, boolean>>, hasName = true): void {
    const { lines, element } = this;
    const isPressed = lines.made.matches(":focus");
    lines.name.element.hidden = !hasName;
    this.count.hidden = true;
    for (const [name, line] of this.byName) {
      line.hidden = isThere[name] !== true;
    }
    if (isPressed && isThere["made"] !== true) {
      // It made a part, and has nothing more to do. The way to that part stands there now.
      (isThere["part"] === true ? lines.part : element).focus({ preventScroll: true });
    }
  }
  /** An arrow is called by what it does, and it stands from one box to another. */
  showArrow(name: string, does: string): void {
    this.lines.name.element.setAttribute("aria-label", "What it does");
    this.head("arrow", does, name.replace("->", "→"));
    this.lines.name.show(does, "What does it do?");
    this.only({});
  }
  /** A sentence on the board has nothing but its words. */
  showWords(says: string): void {
    this.head("text", says.split("\n")[0] ?? "");
    this.lines.words.show(says);
    this.lines.example.show([]);
    this.only({ words: true }, false);
  }
  /** What all of them have in common. A change there changes all of them. */
  showSeveral({ says, names, about, made }: AboutSeveral): void {
    this.head("several", says, names);
    this.copy.hidden = true;
    this.only(
      {
        ...{ kind: about !== undefined, size: about !== undefined, made: made !== undefined },
        ...{ screens: about?.screens.length !== 0, flags: about?.flags.length !== 0 },
      },
      false,
    );
    [this.count.textContent, this.count.hidden] = [says, false];
    this.showMade(made);
    if (about) {
      fillAll(this.lines, this.ways, about);
    }
  }
  show(all: AboutBox): void {
    const { path, box, stands, isSpoken, orders, looks, shows, states, flags, others, lines } =
      all.about;
    const { canTake = false, lacks = [] } = all.field ?? {};
    this.lines.name.element.setAttribute("aria-label", "Name");
    this.head(box.kind ?? "box", box.name, path);
    this.fill(all);
    this.only({
      ...{ "": true, kind: true, size: true, remark: true, flags: flags.length > 0 },
      ...{ part: all.part !== undefined, shows: shows !== undefined, words: isSpoken },
      ...{ order: orders.length > 0, looks: looks !== undefined, lines: lines !== undefined },
      ...{ screens: box.kind === "screen", places: stands !== undefined },
      ...{ state: states !== undefined, more: others.length > 0 },
      ...{ made: all.made !== undefined, takes: canTake, texts: lacks.length > 0 },
    });
    this.showMade(all.made);
  }
  private showMade(made: AsPart | undefined): void {
    const { lines } = this;
    if (made) {
      const { says, does, icon } = made;
      const [sign, words] = lines.made.children;
      if (sign && lines.made.dataset["icon"] !== icon) {
        [lines.made.dataset["icon"], sign.outerHTML] = [icon, iconOf(icon)];
      }
      words?.replaceChildren(says);
      lines.made.title = does;
      lines.made.setAttribute("aria-label", says);
    }
  }
  private fill({ about, remark, part = "", field, canStand, hasOthers }: AboutBox): void {
    const { lines, ways } = this;
    const {
      box,
      kinds,
      words,
      wordsHint,
      example,
      order,
      orders,
      looks,
      sizes,
      stands,
      flags,
      states,
      others,
    } = about;
    lines.shows.show(chipsFor(about.shows));
    lines.kind.show(optionsOf(kinds, ways));
    lines.words.show(words, wordsHint);
    lines.example.show(example ? [{ ...example, id: example.flag }] : []);
    lines.order.show(orders.map((id) => ({ id, ...ORDERS[id], isOn: order === id })));
    lines.looks.show(
      (looks?.states ?? []).map((id) => ({ id, says: id, isOn: hasState(looks ?? {}, id) })),
    );
    lines.newLook.show("", "New state");
    fillField(lines, ways, field);
    lines.sizes.forEach((one, way) => one.show(sizes[way as 0 | 1], box.kind));
    if (about.lines) {
      lines.count.show(about.lines);
    }
    const screens = Object.keys(SCREENS) as readonly Screen[];
    lines.screens.show(screens.map((id) => ({ id, says: id, isOn: isScreen(box, id) })));
    if (stands) {
      lines.places.show(stands, canStand);
      lines.fills.setAttribute("aria-pressed", String(stands.includes("fill")));
    }
    lines.others.setAttribute("aria-disabled", String(!hasOthers));
    lines.flags.show(flags.map(({ flag, ...one }) => ({ ...one, id: flag })));
    lines.state.show(
      typeof box.onlyIn === "string" ? box.onlyIn : (box.onlyIn?.join(", ") ?? ""),
      "always there",
    );
    lines.always.hidden = box.onlyIn === undefined;
    lines.states.replaceChildren(
      ...(states ?? []).map((state) => Object.assign(make("option"), { value: state })),
    );
    lines.remark.show(remark, "for whoever builds it");
    tell(lines.more, others.join(", "));
    lines.part.querySelector("span")?.replaceChildren(part);
    lines.part.setAttribute("aria-label", `Go to ${part}`);
  }
}
