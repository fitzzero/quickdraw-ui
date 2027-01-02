// The lines of the editor, in the order in which one reads them. Each has its label, and a part that shows how it is now.
import type { Flag, Order } from "#board/about";
import type { Want } from "#board/adjust";
import type { Screen } from "#board/screens";
import type { Lines as LineCap } from "#bones/tree";
import { ChipsPart } from "#web/board/layer-chips";
import { FieldPart } from "#web/board/layer-field";
import { ListPart } from "#web/board/layer-list";
import { CountPart, NumberPart } from "#web/board/layer-number";
import { button, make, type Wants } from "#web/board/layer-parts";
import { PlacesPart } from "#web/board/layer-places";
import type { Popup } from "#web/board/popup";

export type { Spots } from "#web/board/layer-places";

/** A change, or only another state that one wants to look at. */
export type Ask = Want | { readonly do: "look"; readonly at: string };
/** What the editor asks for. */
export interface Asked {
  readonly popup: Popup;
  /** How large a pixel of a page is right now. */
  readonly zoom: () => number;
  /** The board shows what that would be like. */
  readonly look: (ask: Ask | undefined) => void;
  readonly want: (ask: Ask) => void;
  readonly call: (name: string) => void;
  readonly say: (words: string) => void;
  /** Another state of the box, by what somebody calls it. */
  readonly addState: (words: string) => void;
  /** What stands at the box for whoever builds it. */
  readonly remark: (words: string) => void;
  readonly elsewhere: () => void;
  /** Goes to the part that this box repeats. */
  readonly visit: () => void;
  /** Makes a part out of it, or goes to the next page that shows this one. */
  readonly part: () => void;
}
const line = (says: string, ...parts: readonly HTMLElement[]): HTMLElement =>
  make("div", "fact", make("span", "", says), ...parts);

export class Lines {
  readonly name: FieldPart;
  readonly kind: ListPart;
  readonly words: FieldPart;
  /** One switch: whether those words are only an example. */
  readonly example: ChipsPart<Flag>;
  readonly order: ChipsPart<Order>;
  readonly looks: ChipsPart<string>;
  readonly newLook: FieldPart;
  /** In which states one always sees the part that it shows. "" is as usual. */
  readonly shows: ChipsPart<string>;
  readonly sizes: readonly [wide: NumberPart, high: NumberPart];
  readonly count: CountPart;
  /** For a field: what somebody types there, and the texts for it that nobody has drawn yet. */
  readonly takes: ListPart;
  readonly texts = { label: button("Add a label"), mistake: button("Add a mistake") };
  readonly screens: ChipsPart<Screen>;
  readonly places: PlacesPart;
  readonly fills = button("Fills its room");
  readonly others = button("Somewhere else");
  readonly flags: ChipsPart<Flag>;
  readonly state: FieldPart;
  /** The states that there are already, for whoever begins to type one. */
  readonly states = make("datalist");
  readonly always = button("Always there");
  readonly remark: FieldPart;
  /** What has no line of its own, in words. */
  readonly more = make("p");
  readonly part = button("", "pick", "external");
  /** What it takes to have it as a part, or where one sees it already. */
  readonly made = button("", "pick", "lift");
  private readonly asked: Asked;

  constructor(asked: Asked) {
    this.asked = asked;
    const { popup, zoom, want } = asked;
    this.name = new FieldPart("Name", asked.call);
    this.name.element.classList.add("called");
    this.kind = new ListPart("What it is", popup);
    this.words = new FieldPart("What it says", asked.say, true);
    const flags = this.asks((flag: Flag) => ({ do: "flag", flag }));
    this.example = new ChipsPart("What the words are", "chips", flags);
    this.order = new ChipsPart(
      "Its boxes",
      "seg",
      this.asks((to) => ({ do: "order", to })),
    );
    this.looks = new ChipsPart(
      "States",
      "chips",
      this.asks((at) => ({ do: "look", at })),
    );
    this.newLook = new FieldPart("New state", asked.addState);
    this.shows = new ChipsPart(
      "Shows it",
      "chips",
      this.asks((state) => ({ do: "as", state })),
    );
    const number = (letter: string, says: string, way: 0 | 1): NumberPart =>
      new NumberPart(
        { letter, says },
        this.asks((to) => ({ do: "size", way, to })),
        popup,
        zoom,
      );
    this.sizes = [number("W", "Wide", 0), number("H", "High", 1)];
    this.count = new CountPart(
      this.asks<LineCap | null>((to) => ({ do: "lines", to: to ?? undefined })),
    );
    this.takes = new ListPart("What somebody types there", popup);
    for (const as of ["label", "mistake"] as const) {
      this.texts[as].addEventListener("click", () => want({ do: "text", as }));
    }
    this.screens = new ChipsPart(
      "Screen",
      "chips",
      this.asks((screen) => ({ do: "screen", screen })),
    );
    this.places = new PlacesPart(this.asks((to) => ({ do: "place", to })));
    this.flags = new ChipsPart("How it is", "chips", flags);
    this.state = new FieldPart("Only in this state", (words) => want({ do: "state", words }));
    this.always.addEventListener("click", () => want({ do: "state", words: "" }));
    this.states.id = "states";
    this.state.element.setAttribute("list", "states");
    this.remark = new FieldPart("Remark", asked.remark, true);
    this.fills.addEventListener("click", () => want({ do: "fill" }));
    this.others.addEventListener("click", () => asked.elsewhere());
    this.part.title = "Go there";
    this.part.addEventListener("click", () => asked.visit());
    this.made.addEventListener("click", () => asked.part());
  }
  /** What a part asks for, in the words of the board. */
  private asks<T>(wantFor: (to: T) => Ask): Wants<T> {
    const { look, want } = this.asked;
    return {
      onTry: (to) => look(to === undefined ? undefined : wantFor(to)),
      onSet: (to) => want(wantFor(to)),
    };
  }
  get fields(): readonly FieldPart[] {
    const [wide, high] = this.sizes;
    const { name, words, newLook, count, state, remark } = this;
    return [name, words, newLook, wide.field, high.field, count.field, state, remark];
  }
  /** By their names, in their order. An empty name is a line between those that don't belong together. */
  all(): readonly (readonly [name: string, line: HTMLElement])[] {
    const { words, example, sizes, places, fills, others, state, always } = this;
    const [wide, high] = sizes;
    const stands = make("div", "stands", places.element, make("div", "", fills, others));
    return [
      ["part", line("Same as", this.part)],
      ["shows", line("Shows it", this.shows.element)],
      ["kind", line("What it is", this.kind.element)],
      ["words", line("Says", make("div", "says", words.element, example.element))],
      ["order", line("Its boxes", this.order.element)],
      ["looks", line("States", make("div", "looks", this.looks.element, this.newLook.element))],
      ["", make("hr")],
      ["size", line("Size", make("div", "sizes", wide.element, high.element))],
      ["lines", line("Lines", this.count.element)],
      ["takes", line("Takes", this.takes.element)],
      ["texts", line("Around it", make("div", "late", this.texts.label, this.texts.mistake))],
      ["screens", line("", this.screens.element)],
      ["places", line("Stands", stands)],
      ["flags", this.flags.element],
      ["", make("hr")],
      ["made", line("Part", this.made)],
      ["state", line("Only in", make("div", "late", state.element, always), this.states)],
      ["remark", line("Remark", this.remark.element)],
      ["more", this.more],
    ];
  }
}
