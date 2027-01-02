// The app for choice.spec.ts: an order with a size, some shirts in a list with a fit each, a color that one can take back, and a role in a
// dialog and in a menu. It says to a test what code has heard, and changes what a test wants to be changed.
import {
  button,
  choice,
  column,
  drawing,
  each,
  field,
  fill,
  type Fill,
  type Option,
  row,
  screen,
  text,
  tick,
} from "@fitzzero/quickdraw-ui/draw";
import { change } from "@fitzzero/quickdraw-ui/bones";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import {
  dressedChoicesSkin,
  type InviteState,
  nightOnlyDressedSkin,
  SearchHarness,
  showInvite,
  startInviteState,
} from "./choice-invite";

const Shop = drawing({
  Order: screen({
    Bar: row.high(60)({ More: button("More"), Ask: button("Ask"), Name: field("Your name").rest }),
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    "Size mistake": text("None of these is left").for("Size").onlyIn("wrong"),
    Shirts: column.rest.scrolls({
      Shirt: row.many.to("Order")({
        Who: text.rest,
        "Fit label": text("Ada's fit").example.for("Fit"),
        Fit: choice("Fit").wide(160),
      }),
    }),
    Foot: row({
      "Color label": text("Color").for("Color"),
      Color: choice("Any").rest,
      Back: button("Take it back").onlyIn("chosen"),
    }),
    Menu: column.wide(200).over("Order").below("More")({
      Sort: choice("Sort by"),
      Last: button("Last"),
    }),
    Sure: column.over("Order").at("middle")({
      Role: choice("Role"),
      Done: button("Done"),
    }),
  }),
  Cabin: screen({
    Ask: button("Ask"),
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    "Deck label": text("Deck").for("Deck"),
    Deck: choice("Lower", "Main", "Upper").row,
    "Deck mistake": text("Pick a deck").for("Deck").onlyIn("wrong"),
    Extras: choice("Bag", "Tag", "Map").column.several,
    PackRow: row({
      "Packed label": text("Pack it").for("Packed"),
      Packed: tick("Packed"),
    }),
    Tasks: column.rest.scrolls({
      Task: row.many({
        Item: text.rest,
        Meal: choice("Any meal").wide(110),
        Hold: tick("Hold"),
        Clear: tick("Clear"),
      }),
    }),
    Sure: column.over("Cabin").at("middle")({
      Seat: choice("Window", "Aisle").row,
      Confirm: tick("I'm sure"),
      Done: button("Done"),
    }),
  }),
  "Cabin phone": screen({
    "Deck label": text("Deck").for("Deck"),
    Deck: choice("Choose a deck"),
    Packed: tick("Packed"),
  }),
});
/** Somebody has changed the drawing while its page is open. */
const { tree: Changed } = change(Shop, [
  { do: "set", box: "Order.Size", facts: { high: 60 } },
]) as unknown as { readonly tree: typeof Shop };
type Id = string | number;
export interface State extends InviteState {
  readonly isChanged: boolean;
  readonly mode: "order" | "cabin" | "phone" | "invite";
  readonly size: Id | null;
  readonly deck: Id | null;
  readonly deckOptions: readonly Option[] | undefined;
  readonly deckWrong: string | boolean;
  readonly extras: readonly Id[];
  readonly packed: boolean;
  readonly seat: Id | null;
  readonly confirmed: boolean;
  readonly tasks: readonly string[];
  readonly options: readonly Option[] | undefined;
  /** What code does with what somebody chooses: it takes that, or leaves it as it is, or nobody can choose while a server thinks. */
  readonly does: "take" | "refuse" | "wait" | "forget";
  readonly wrong: string | boolean;
  readonly shirts: readonly string[];
  readonly fits: Readonly<Record<string, Id>>;
  /** What there is for each of them. */
  readonly fittings: readonly Option[];
  readonly open: "menu" | "dialog" | null;
  readonly role: Id | null;
  readonly color: string | null;
  readonly name: string;
}
export interface App {
  readonly set: Setter<State>;
  /** All that code has heard since the last time that somebody asked. */
  readonly heard: () => readonly string[];
  /** What `watch` has said. */
  readonly said: readonly string[];
  /** What a server that somebody waits for says at last. */
  readonly answer: () => void;
  readonly aborted: () => readonly string[];
  readonly respondWho: (query: string, items: readonly Option[] | undefined) => boolean;
  readonly respondGuests: (query: string, items: readonly Option[] | undefined) => boolean;
  readonly wearDressed: (dressed: boolean) => void;
  readonly wearSkin: (mode: "bones" | "dressed" | "night-only") => void;
  readonly setPlain: (isPlain: boolean) => void;
}
export const SIZES = [
  { id: "s", says: "Small" },
  { id: "m", says: "Medium" },
  { id: "l", says: "Large" },
] as const;
const DECKS = [
  { id: "low", says: "Lower" },
  { id: "main", says: "Main" },
  { id: "up", says: "Upper" },
] as const;
const EXTRA_ITEMS = ["Bag", "Tag", "Map"] as const;
const SEATS = ["Window", "Aisle"] as const;
const ROLES = ["Captain", "Cook", "Mate"] as const;

const heard: string[] = [];
const said: string[] = [];
let answers: (() => void)[] = [];
const searchHarness = new SearchHarness();
const hear = (what: string): void => {
  heard.push(what);
};
/** Whoever writes JSON tells a text from a number. */
const write = (what: string, id: Id | readonly Id[] | boolean): void =>
  hear(`${what} ${JSON.stringify(id)}`);

const ShirtRow = (
  who: string,
  { fits, fittings, set }: Pick<State, "fits" | "fittings"> & { readonly set: Setter<State> },
): Fill<typeof Shop, "Shirt"> => ({
  onPress: () => hear(`pressed ${who}`),
  Who: who,
  "Fit label": `${who}'s fit`,
  Fit: {
    value: fits[who] ?? null,
    options: fittings,
    onChoose: (fit: Id) => {
      write(who, fit);
      set((now) => ({ fits: { ...now.fits, [who]: fit } }));
    },
  },
});
const taskRow = (who: string, set: Setter<State>): Fill<typeof Shop, "Task"> => ({
  Item: who,
  Meal: { value: null, options: ["Soup", "Bread"], onChoose: (meal: Id) => write(who, meal) },
  Hold: { on: false, onToggle: (on: boolean) => write(`hold ${who}`, on) },
  Clear: {
    on: false,
    onToggle: () => {
      write("cleared", who);
      set((now) => ({ tasks: now.tasks.filter((one) => one !== who) }));
    },
  },
});
const cabinSure = (state: State, set: Setter<State>, onClose: () => void) =>
  state.open === "dialog"
    ? {
        Seat: {
          value: state.seat,
          options: SEATS,
          onChoose: (next: Id) => {
            write("seat", next);
            set(() => ({ seat: next }));
          },
        },
        Confirm: {
          on: state.confirmed,
          onToggle: (on: boolean) => {
            write("confirm", on);
            set(() => ({ confirmed: on }));
          },
        },
        Done: onClose,
        onClose,
      }
    : null;

const showCabin = (state: State, set: Setter<State>, chooseSize: (next: Id) => void) => {
  const { size, deck, deckOptions, deckWrong, extras, packed, options, does } = state;
  const chooseDeck = (next: Id): void => {
    write("deck", next);
    if (does === "take") {
      set(() => ({ deck: next }));
    }
  };
  const togglePacked = (on: boolean): void => {
    write("packed", on);
    if (does === "take") {
      set(() => ({ packed: on }));
    }
  };
  const onClose = (): void => {
    hear("closed");
    set(() => ({ open: null }));
  };
  if (state.mode === "phone") {
    return fill(Shop, "Cabin phone", {
      Deck: { value: deck, options: deckOptions, onChoose: does === "forget" ? null : chooseDeck },
      Packed: { on: packed, onToggle: does === "forget" ? null : togglePacked },
    });
  }
  return fill(Shop, "Cabin", {
    Ask: () => set(() => ({ open: "dialog" })),
    Size: { value: size, options, onChoose: does === "forget" ? null : chooseSize },
    Deck: {
      value: deck,
      options: deckOptions,
      wrong: deckWrong,
      onChoose: does === "forget" ? null : chooseDeck,
    },
    Extras: {
      value: extras,
      options: EXTRA_ITEMS,
      onChoose:
        does === "forget"
          ? null
          : (next: readonly Id[]) => {
              write("extras", next);
              if (does === "take") {
                set(() => ({ extras: next }));
              }
            },
    },
    Packed: { on: packed, onToggle: does === "forget" ? null : togglePacked },
    Task: each(state.tasks, taskRow, set),
    Sure: cabinSure(state, set, onClose),
  });
};

const order: Screen<State> = {
  start: () => ({
    ...startInviteState(),
    ...{ size: null, options: SIZES, does: "take", wrong: false, open: null, role: null, name: "" },
    ...{ color: null, isChanged: false, mode: "order" },
    ...{ deck: null, deckOptions: DECKS, deckWrong: false, extras: [], packed: false },
    ...{ seat: null, confirmed: false, tasks: [] },
    ...{ shirts: ["Ada", "Ben", "Cleo"], fits: { Cleo: "Wide" }, fittings: ["Slim", "Wide", 46] },
  }),
  show: (state, set) => {
    if (state.mode === "invite") {
      return showInvite(state, set as unknown as Setter<InviteState>, searchHarness, hear);
    }
    const { size, options, does, wrong, shirts, open, role, color, name } = state;
    const choose = (next: Id): void => {
      write("size", next);
      if (does === "take" || does === "wait") {
        set(() => ({ size: next, ...(does === "wait" && { does: "forget" as const }) }));
      }
      if (does === "wait") {
        answers.push(() => set(() => ({ does: "take" })));
      }
    };
    if (state.mode !== "order") {
      return showCabin(state, set, choose);
    }
    const onClose = (): void => {
      hear("closed");
      set(() => ({ open: null }));
    };
    const roles = (what: string) => ({
      ...{ value: role, options: ROLES },
      onChoose: (next: (typeof ROLES)[number]) => {
        write(what, next);
        set(() => ({ role: next }));
      },
    });
    return fill(state.isChanged ? Changed : Shop, "Order", {
      More: () => set((now) => ({ open: now.open === "menu" ? null : "menu" })),
      Ask: () => set(() => ({ open: "dialog" })),
      Name: {
        value: name,
        onType: (words) => set(() => ({ name: words })),
        onLeave: () => hear("left"),
      },
      Size: { value: size, options, wrong, onChoose: does === "forget" ? null : choose },
      Shirt: each(shirts, ShirtRow, { fits: state.fits, fittings: state.fittings, set }),
      Foot: color === null ? null : "chosen",
      Color: {
        ...{ value: color, options: ["Red", "Blue"] },
        onChoose: (next: string) => set(() => ({ color: next })),
      },
      Back: () => set(() => ({ color: null })),
      Menu: open === "menu" ? { Sort: roles("sort"), Last: () => hear("last"), onClose } : null,
      Sure: open === "dialog" ? { Role: roles("role"), Done: onClose, onClose } : null,
    });
  },
};

const root = document.getElementById("app") as HTMLElement;
let set: Setter<State> | undefined;
const playing = play(
  root,
  {
    ...order,
    // The one that a page gets is the one that a test takes as well.
    show: (state, setter) => {
      set = setter;
      return order.show(state, setter);
    },
  },
  {
    ...{ skin: root.hasAttribute("data-dressed") ? dressedChoicesSkin : bones },
    isPlain: root.hasAttribute("data-plain"),
    checks: watch((what) => said.push(what)),
  },
);
const app: App = {
  set: (next) => set?.(next),
  heard: () => heard.splice(0),
  said,
  answer: () => {
    const all = answers;
    answers = [];
    for (const one of all) {
      one();
    }
  },
  aborted: () => searchHarness.aborted(),
  respondWho: (query, items) =>
    searchHarness.respondWho(query, items, set as unknown as Setter<InviteState> | undefined),
  respondGuests: (query, items) =>
    searchHarness.respondGuests(query, items, set as unknown as Setter<InviteState> | undefined),
  wearDressed: (dressed) => playing.wear(dressed ? dressedChoicesSkin : bones),
  wearSkin: (mode) =>
    playing.wear(
      mode === "dressed"
        ? dressedChoicesSkin
        : mode === "night-only"
          ? nightOnlyDressedSkin
          : bones,
    ),
  setPlain: (isPlain) => playing.setPlain(isPlain),
};
Object.assign(window, { app });
